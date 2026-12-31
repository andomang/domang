// ============================================================
// AsteraOnline.cs - 포켓몬스터 아스테라 "다른 트레이너 보기" 실시간 통신 (/ws/astera)
//   로그인한 회원끼리 같은 맵에 있으면 서로의 위치·방향을 주고받아, 게임이 반투명 캐릭터로 그린다.
//   * 웹소켓 1개 = 회원 1명. 같은 회원이 다른 탭으로 또 접속하면 예전 연결을 끊음
//   * 다른 사람에게는 로그인 아이디 대신 접속 번호(id)와 닉네임만 보냄
//   * 메시지는 작은 JSON 한 종류(pos)만 받음. 크기·횟수·값 범위를 검사하고 어긋나면 버림
//   * 상태는 메모리에만 둠 (서버를 다시 켜면 모두 다시 접속). DB 는 쓰지 않음
// Program.cs 에서 app.MapAsteraOnline() 한 줄로 등록 (UseWebSockets 는 그 안에서 켬)
//   * 대전(2단계): 신청(ch) → 수락(ans) → 서버가 확률 시작값(seed)을 정해 두 사람에게 start →
//     전투 중 메시지(b)는 상대에게 그대로 전달 → 끝(end). 상대 연결이 끊기면 bye.
//     전투 계산은 두 브라우저가 같은 seed 로 똑같이 하고, 서버는 전달만 함 (game/pvp.js)
//   * 레이팅: 끝나면 두 사람이 각자 결과(res)를 보냄 → 둘이 맞을 때만 기록 (엘로 방식, 처음 1000점).
//     대전 중 나간 사람은 패배. 같은 두 사람끼리는 하루 3판까지만 점수에 들어감 (부계정 점수 쌓기 방지)
//     랭킹: GET /api/astera/pvp/rank (포켓몬센터 랭킹 안내원)
// ============================================================
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MetaSearch.Services;

namespace MetaSearch;

public static partial class AsteraOnline
{
    // 접속한 사람 한 명의 상태
    sealed class Peer
    {
        public required int Id;                 // 다른 사람에게 보이는 접속 번호 (로그인 아이디는 숨김)
        public required string Uid;             // 로그인 아이디 (서버 안에서 중복 접속 확인용)
        public required string Nick;            // 머리 위 이름: 처음엔 회원 닉네임, 게임이 트레이너 이름을 보내면 그걸로
        public required WebSocket Ws;
        public string Room = "";                // 지금 있는 맵 (빈 값 = 타이틀 등 맵 밖)
        public int X, Y;
        public string Dir = "down", Gender = "M";
        public string Title = "";             // 칭호 (s1p 시즌 1 개척자 / s1c 시즌 1 챔피언 만 허용)
        public int Spd = 2;                     // 걷는 속도 (2 = 걷기, 4 = 달리기): 받는 쪽이 같은 속도로 걸어 자연스럽게 보이게
        public readonly SemaphoreSlim SendLock = new(1, 1);   // 웹소켓은 동시에 두 번 보낼 수 없어서 순서대로
        public int Count; public long WindowStart;            // 초당 메시지 수 제한용
        public int ChTo;                        // 내가 대전을 신청한 상대 (0 = 없음)
        public int Opp;                         // 대전 중인 상대 (0 = 대전 중 아님)
        public Match? Match;                    // 이번 대전 (결과 기록용)
        public bool Admin;                      // 사이트 관리자: 온라인 유저 목록(who)에 칸 위치까지 받음 (관리자 도구의 텔레포트)
        public long ChatAt;                     // 마지막으로 채팅을 보낸 시각 (Environment.TickCount64, 3초 간격 검사)
        public long MuteEnd;                    // 채팅 금지가 끝나는 시각 (TickCount64 기준, 0 = 금지 아님). AsteraChat.cs
        public int Strikes;                     // 이번 접속에서 욕설이 걸린 횟수 (3번이면 10분 자동 금지)
    }

    // 대전 한 판: 두 사람과 각자 보낸 결과 ("win"/"lose"/"draw")
    sealed class Match
    {
        public required Peer P, F;
        public string? RepP, RepF;
        public int Done;                        // 1이면 이미 기록함 (두 번 기록 방지)
    }

    static readonly ConcurrentDictionary<int, Peer> Peers = new();
    static DbService? Db;
    const int RatingK = 32, PairDailyMax = 3;
    static int _nextId;
    const int MaxPeers = 300;            // 라즈베리파이 보호: 동시 접속 상한
    const int MaxMsgBytes = 8192;        // pos 는 100바이트 남짓, 대전 시작 때 보내는 파티 정보(6마리)가 가장 큼
    const int MaxMsgsPerSec = 25;        // 게임은 칸을 옮길 때마다 보냄 (자전거 초당 15칸) → 넉넉한 상한

    // 맵 이름: 게임 맵 키(영문 대문자·숫자·_) + 실내면 "@바깥맵"
    static readonly Regex RoomRe = new(@"^[A-Za-z0-9_]{1,40}(@[A-Za-z0-9_]{0,40})?$", RegexOptions.Compiled);
    static readonly HashSet<string> Dirs = new() { "down", "up", "left", "right" };

    public static void MapAsteraOnline(this WebApplication app)
    {
        Db = app.Services.GetRequiredService<DbService>();
        try
        {
            using var conn = Db.OpenConnection();
            Dapper.SqlMapper.Execute(conn, @"
                CREATE TABLE IF NOT EXISTS astera_pvp (
                    userid VARCHAR(50) PRIMARY KEY, name VARCHAR(20) NOT NULL DEFAULT '',
                    rating INT NOT NULL DEFAULT 1000, wins INT NOT NULL DEFAULT 0, losses INT NOT NULL DEFAULT 0, draws INT NOT NULL DEFAULT 0,
                    updated_at TIMESTAMP NOT NULL DEFAULT NOW());
                CREATE TABLE IF NOT EXISTS astera_pvp_log (
                    id SERIAL PRIMARY KEY, a VARCHAR(50) NOT NULL, b VARCHAR(50) NOT NULL,
                    result SMALLINT NOT NULL, rated BOOLEAN NOT NULL, at TIMESTAMP NOT NULL DEFAULT NOW());
                CREATE INDEX IF NOT EXISTS astera_pvp_log_at ON astera_pvp_log (at);");
            InitChat(conn);   // 채팅 기록·채팅 금지 표 (AsteraChat.cs)
        }
        catch (Exception ex) { Console.Error.WriteLine("[AsteraOnline] 레이팅 테이블 만들기 실패: " + ex.Message); }

        // 랭킹: 상위 10명 + 내 순위 (로그인했을 때)
        app.MapGet("/api/astera/pvp/rank", (HttpContext ctx) =>
        {
            ctx.Response.Headers.CacheControl = "no-store";
            string? uid = ctx.Session.GetString("UserID");
            using var conn = Db.OpenConnection();
            var top = Dapper.SqlMapper.Query(conn,
                "SELECT name AS n, rating AS r, wins AS w, losses AS l, draws AS d FROM astera_pvp ORDER BY rating DESC, wins DESC, updated_at LIMIT 10").ToList();
            object? me = null;
            if (uid != null)
                me = Dapper.SqlMapper.QueryFirstOrDefault(conn, @"
                    SELECT rating AS r, wins AS w, losses AS l, draws AS d,
                           (SELECT COUNT(*) + 1 FROM astera_pvp o WHERE o.rating > p.rating) AS rank
                    FROM astera_pvp p WHERE userid = @uid", new { uid });
            return Results.Json(new { top, me });
        });

        app.UseWebSockets(new WebSocketOptions { KeepAliveInterval = TimeSpan.FromSeconds(30) });   // 터널이 놀고 있는 연결을 끊지 않게

        app.Map("/ws/astera", async (HttpContext ctx, DbService db, MemberDao dao) =>
        {
            if (!ctx.WebSockets.IsWebSocketRequest) { ctx.Response.StatusCode = 400; return; }
            string? uid = AutoLogin.Restore(ctx, db, dao);   // 세션이 만료됐어도 로그인 유지 쿠키가 있으면 복구
            if (uid == null) { ctx.Response.StatusCode = 401; return; }   // 회원만
            if (Peers.Count >= MaxPeers) { ctx.Response.StatusCode = 503; return; }

            using var ws = await ctx.WebSockets.AcceptWebSocketAsync();
            // 같은 회원의 예전 연결은 정리 (탭 두 개로 같은 사람이 둘로 보이지 않게)
            foreach (var old in Peers.Values.Where(p => p.Uid == uid).ToList()) await Drop(old);

            string nick = ctx.Session.GetString("UserName") ?? "";
            if (nick.Length == 0) nick = "트레이너";
            if (nick.Length > 12) nick = nick[..12];
            bool admin = false;
            try
            {
                using var conn = db.OpenConnection();
                admin = Dapper.SqlMapper.ExecuteScalar<int?>(conn, "SELECT isadmin FROM members WHERE userid = @uid", new { uid }) == 1;
            }
            catch (Exception) { /* DB 오류면 일반 회원으로 */ }
            var me = new Peer { Id = Interlocked.Increment(ref _nextId), Uid = uid, Nick = nick, Ws = ws, Admin = admin };
            me.MuteEnd = LoadMute(db, uid);   // 관리자가 걸어 둔 채팅 금지가 남아 있으면 이어서 (AsteraChat.cs)
            Peers[me.Id] = me;
            await BroadcastCount();
            await SendChatHistory(me);         // 들어오자마자 최근 전체 채팅을 보여 줌
            try { await Receive(me, ctx.RequestAborted); }
            catch (WebSocketException) { /* 브라우저가 갑자기 닫힘 → 아래에서 정리 */ }
            catch (OperationCanceledException) { }
            finally { await Drop(me); }
        });
    }

    // 받기 반복: 메시지 하나씩 읽어 검사 후 처리
    static async Task Receive(Peer me, CancellationToken ct)
    {
        var buf = new byte[MaxMsgBytes];
        while (me.Ws.State == WebSocketState.Open)
        {
            int len = 0;
            WebSocketReceiveResult r;
            do
            {
                if (len >= buf.Length) return;   // 너무 긴 메시지 → 연결 끊음
                r = await me.Ws.ReceiveAsync(new ArraySegment<byte>(buf, len, buf.Length - len), ct);
                if (r.MessageType == WebSocketMessageType.Close) return;
                len += r.Count;
            } while (!r.EndOfMessage);
            if (r.MessageType != WebSocketMessageType.Text) continue;

            // 초당 횟수 제한: 넘치면 그 초 동안 받은 것은 버림
            long sec = Environment.TickCount64 / 1000;
            if (me.WindowStart != sec) { me.WindowStart = sec; me.Count = 0; }
            if (++me.Count > MaxMsgsPerSec) continue;

            try { await OnMessage(me, buf.AsMemory(0, len)); }
            catch (JsonException) { /* 형식이 틀린 메시지는 무시 */ }
        }
    }

    // 메시지 종류(t)에 따라 나눠 처리. t 가 없으면 위치(pos)
    static async Task OnMessage(Peer me, ReadOnlyMemory<byte> data)
    {
        using var doc = JsonDocument.Parse(data);
        var o = doc.RootElement;
        if (o.ValueKind != JsonValueKind.Object) return;
        string t = o.TryGetProperty("t", out var te) && te.ValueKind == JsonValueKind.String ? te.GetString()! : "";
        int to = o.TryGetProperty("to", out var toe) && toe.TryGetInt32(out var tv) ? tv : 0;
        switch (t)
        {
            case "": if (data.Length <= 512) await OnPos(me, o); return;   // 위치는 작아야 정상
            case "ch": await OnChallenge(me, to); return;
            case "ans":
                await OnAnswer(me, to, o.TryGetProperty("ok", out var ok) && ok.ValueKind == JsonValueKind.True,
                    o.TryGetProperty("why", out var we) && we.ValueKind == JsonValueKind.String ? we.GetString()! : "");
                return;
            case "chcancel":
                // 신청한 사람이 X 로 취소 → 받은 사람의 질문 창을 닫게 알림
                if (me.ChTo == to && to != 0)
                {
                    me.ChTo = 0;
                    if (Peers.TryGetValue(to, out var tg)) await Send(tg, JsonSerializer.SerializeToUtf8Bytes(new { t = "chcancel", from = me.Id }), true);
                }
                return;
            case "b":
                // 대전 중 메시지: 상대에게 그대로 전달 (내용은 게임끼리 확인). 버리면 전투가 멈추므로 기다렸다 보냄
                if (me.Opp != 0 && Peers.TryGetValue(me.Opp, out var opp) && opp.Opp == me.Id) await Send(opp, data.ToArray(), true);
                return;
            case "end": EndMatch(me); return;
            case "res":
                // 대전 결과 보고: 내 편 기준 win/lose/draw. 두 사람 것이 맞으면 기록
                string r = o.TryGetProperty("r", out var re) && re.ValueKind == JsonValueKind.String ? re.GetString()! : "";
                var mt = me.Match;
                if (mt == null) return;
                if (r == "none") { Interlocked.Exchange(ref mt.Done, 1); return; }   // 무효·응답 없음 → 기록하지 않고 닫음
                if (r is not ("win" or "lose" or "draw")) return;
                if (mt.P == me) mt.RepP = r; else mt.RepF = r;
                if (mt.RepP != null && mt.RepF != null)
                {
                    bool same = (mt.RepP, mt.RepF) is ("win", "lose") or ("lose", "win") or ("draw", "draw");
                    if (same) await Record(mt, mt.RepP == "win" ? 1 : mt.RepP == "lose" ? 2 : 0);
                    else Interlocked.Exchange(ref mt.Done, 1);   // 서로 다른 결과 → 기록 안 함
                }
                return;
            case "who":
                // 지금 접속한 사람 목록 (맵에 있는 사람만). 일반 회원은 접속 번호(배틀 신청용)·이름·맵만, 관리자는 텔레포트용 칸 위치까지
                //   접속 번호는 같은 맵 사람에게 이미 보내는 값이라 새로 드러나는 정보가 아님 (로그인 아이디는 안 보냄)
                //   설정에서 "다른 트레이너 보기"를 끈 사람은 연결이 없어서 목록에도 없음
                var here = Peers.Values.Where(p => p.Id != me.Id && p.Room.Length > 0);
                object list = me.Admin
                    ? here.Select(p => new { id = p.Id, n = p.Nick, m = p.Room, x = p.X, y = p.Y }).ToList()
                    : here.Select(p => new { id = p.Id, n = p.Nick, m = p.Room }).ToList();
                await Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "who", list }), true);
                return;
            case "chat": await OnChat(me, o); return;   // 채팅 (AsteraChat.cs)
        }
    }

    // 대전 신청: 같은 맵에 있고 둘 다 대전 중이 아닐 때만 상대에게 전달
    static async Task OnChallenge(Peer me, int to)
    {
        if (to == me.Id || !Peers.TryGetValue(to, out var target)) return;
        string? why = me.Opp != 0 ? "이미 대전 중입니다." : target.Opp != 0 ? "상대가 다른 사람과 대전 중이다." :
            // 접속자 목록의 "배틀하기"로 다른 맵 사람에게도 신청할 수 있음 (대전 메시지는 서버가 전달만 해서 맵이 달라도 됨)
            //   둘 다 맵 안(타이틀 화면이 아닌 곳)에 있어야 함
            me.Room.Length == 0 || target.Room.Length == 0 ? "상대가 지금 게임 밖에 있다." : null;
        if (why != null) { await Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "chno", why }), true); return; }
        me.ChTo = to;
        await Send(target, JsonSerializer.SerializeToUtf8Bytes(new { t = "ch", from = me.Id, n = me.Nick }), true);
    }

    // 신청 받은 사람의 대답: 수락이면 시작값을 정해 두 사람에게 start (신청한 쪽 = 전투의 p, 받은 쪽 = f)
    static async Task OnAnswer(Peer me, int from, bool ok, string why)
    {
        if (!Peers.TryGetValue(from, out var ch) || ch.ChTo != me.Id) return;   // 나에게 신청한 적 없으면 무시
        ch.ChTo = 0;
        if (!ok || ch.Opp != 0 || me.Opp != 0 || ch.Room.Length == 0 || me.Room.Length == 0)
        {
            // 거절 이유: off = 설정에서 대전 거부, busy = 대화·메뉴·전투 중이라 자동 거절, 그 밖 = 직접 거절
            string msg = ok ? "대전을 시작할 수 없었다." :
                why == "off" ? Eunneun(me.Nick) + " 대전 신청을 받지 않고 있다." :
                why == "busy" ? Eunneun(me.Nick) + " 지금 바쁜 것 같다." : me.Nick + "에게 거절당했다.";
            await Send(ch, JsonSerializer.SerializeToUtf8Bytes(new { t = "chno", why = msg }), true);
            return;
        }
        ch.Opp = me.Id; me.Opp = ch.Id;
        ch.Match = me.Match = new Match { P = ch, F = me };
        int seed = System.Security.Cryptography.RandomNumberGenerator.GetInt32(1, int.MaxValue);
        await Send(ch, JsonSerializer.SerializeToUtf8Bytes(new { t = "start", seed, side = "p", opp = me.Id, n = me.Nick, g = me.Gender }), true);
        await Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "start", seed, side = "f", opp = ch.Id, n = ch.Nick, g = ch.Gender }), true);
    }

    // 결과 기록 (엘로): result 1 = P 승, 2 = F 승, 0 = 무승부. 두 사람에게 점수 변화(rated)를 알림
    static async Task Record(Match m, int result)
    {
        if (Interlocked.Exchange(ref m.Done, 1) == 1 || Db == null) return;
        string a = m.P.Uid, b = m.F.Uid;
        if (a == b) return;
        int dA = 0, rA = 1000, rB = 1000; bool rated;
        try
        {
            using var conn = Db.OpenConnection();
            using var tx = conn.BeginTransaction();
            // 같은 두 사람끼리 최근 24시간 동안 점수에 들어간 판 수
            int recent = Dapper.SqlMapper.ExecuteScalar<int>(conn, @"
                SELECT COUNT(*) FROM astera_pvp_log WHERE rated AND at > NOW() - INTERVAL '1 day'
                  AND ((a = @a AND b = @b) OR (a = @b AND b = @a))", new { a, b }, tx);
            rated = recent < PairDailyMax;
            foreach (var (u, n) in new[] { (a, m.P.Nick), (b, m.F.Nick) })
                Dapper.SqlMapper.Execute(conn, "INSERT INTO astera_pvp (userid, name) VALUES (@u, @n) ON CONFLICT (userid) DO UPDATE SET name = @n", new { u, n }, tx);
            rA = Dapper.SqlMapper.ExecuteScalar<int>(conn, "SELECT rating FROM astera_pvp WHERE userid = @a FOR UPDATE", new { a }, tx);
            rB = Dapper.SqlMapper.ExecuteScalar<int>(conn, "SELECT rating FROM astera_pvp WHERE userid = @b FOR UPDATE", new { b }, tx);
            if (rated)
            {
                double eA = 1 / (1 + Math.Pow(10, (rB - rA) / 400.0)), sA = result == 1 ? 1 : result == 2 ? 0 : 0.5;
                dA = (int)Math.Round(RatingK * (sA - eA));
                const string upd = @"UPDATE astera_pvp SET rating = GREATEST(0, rating + @d), wins = wins + @w, losses = losses + @l, draws = draws + @dr, updated_at = NOW() WHERE userid = @u";
                Dapper.SqlMapper.Execute(conn, upd, new { u = a, d = dA, w = result == 1 ? 1 : 0, l = result == 2 ? 1 : 0, dr = result == 0 ? 1 : 0 }, tx);
                Dapper.SqlMapper.Execute(conn, upd, new { u = b, d = -dA, w = result == 2 ? 1 : 0, l = result == 1 ? 1 : 0, dr = result == 0 ? 1 : 0 }, tx);
            }
            Dapper.SqlMapper.Execute(conn, "INSERT INTO astera_pvp_log (a, b, result, rated) VALUES (@a, @b, @result, @rated)", new { a, b, result = (short)result, rated }, tx);
            tx.Commit();
        }
        catch (Exception ex) { Console.Error.WriteLine("[AsteraOnline] 대전 기록 실패: " + ex.Message); return; }
        string? no = rated ? null : "같은 상대와는 하루 " + PairDailyMax + "판까지만 점수에 들어갑니다.";
        await Send(m.P, JsonSerializer.SerializeToUtf8Bytes(new { t = "rated", from = rA, d = dA, no }), true);
        await Send(m.F, JsonSerializer.SerializeToUtf8Bytes(new { t = "rated", from = rB, d = -dA, no }), true);
    }

    // 대전 끝: 나와 상대의 대전 표시를 지움 (둘 중 한 명만 보내도 됨). 결과 기록용 Match 는 상대 보고를 기다려야 해서 그대로 둠
    static void EndMatch(Peer me)
    {
        if (me.Opp != 0 && Peers.TryGetValue(me.Opp, out var opp) && opp.Opp == me.Id) opp.Opp = 0;
        me.Opp = 0;
    }

    // pos 메시지: {"m":"ROUTE1","x":3,"y":5,"d":"down","g":"M"} — m 이 빈 값이면 맵 밖(타이틀 등)
    static async Task OnPos(Peer me, JsonElement o)
    {
        string room = o.TryGetProperty("m", out var m) && m.ValueKind == JsonValueKind.String ? m.GetString()! : "";
        if (room.Length > 0 && !RoomRe.IsMatch(room)) return;
        int x = o.TryGetProperty("x", out var xe) && xe.TryGetInt32(out var xv) ? xv : -1;
        int y = o.TryGetProperty("y", out var ye) && ye.TryGetInt32(out var yv) ? yv : -1;
        string d = o.TryGetProperty("d", out var de) && de.ValueKind == JsonValueKind.String ? de.GetString()! : "";
        string g = o.TryGetProperty("g", out var ge) && ge.ValueKind == JsonValueKind.String && ge.GetString() == "F" ? "F" : "M";
        if (room.Length > 0 && (x < 0 || x > 999 || y < 0 || y > 999 || !Dirs.Contains(d))) return;
        // 게임 속 트레이너 이름이 오면 그걸 보여 줌 (1~12자, 제어 문자 없음). 없거나 이상하면 회원 닉네임 그대로
        if (o.TryGetProperty("n", out var ne) && ne.ValueKind == JsonValueKind.String)
        {
            string n = ne.GetString()!.Trim();
            if (n.Length is > 0 and <= 12 && !n.Any(char.IsControl)) me.Nick = n;
        }

        // 걷기 속도: 칸 크기(32)의 약수 2·4·8 만 (그 밖의 값이면 걷기)
        me.Spd = o.TryGetProperty("s", out var se) && se.TryGetInt32(out var sv) && sv is 2 or 4 or 8 ? sv : 2;
        // 칭호: 정해진 값만 (아무 글자나 남의 화면에 띄우지 못하게)
        me.Title = o.TryGetProperty("ti", out var te) && te.ValueKind == JsonValueKind.String && te.GetString() is "s1p" or "s1c" ? te.GetString()! : "";
        string oldRoom = me.Room;
        me.Room = room; me.X = x; me.Y = y; me.Dir = room.Length > 0 ? d : "down"; me.Gender = g;

        if (oldRoom != room)
        {
            // 떠난 맵 사람들에게: 이 사람 지우기
            if (oldRoom.Length > 0) await Broadcast(oldRoom, me.Id, Leave(me.Id));
            if (room.Length == 0) return;
            // 새 맵에 이미 있던 사람들을 나에게 한 번에
            var others = Peers.Values.Where(p => p.Id != me.Id && p.Room == room).Select(PosObj).ToList();
            await Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "all", list = others }));
        }
        if (room.Length > 0) await Broadcast(room, me.Id, JsonSerializer.SerializeToUtf8Bytes(PosObj(me)));
    }

    // 접속자 수: 들어오거나 나갈 때마다 모두에게 (게임 화면 오른쪽 위 "접속 N명")
    static Task BroadcastCount()
    {
        var msg = JsonSerializer.SerializeToUtf8Bytes(new { t = "cnt", n = Peers.Count });
        return Task.WhenAll(Peers.Values.Select(p => Send(p, msg)));
    }

    // 이름 + 은/는 (마지막 글자에 받침이 있으면 "은")
    static string Eunneun(string s)
    {
        char c = s.Length > 0 ? s[^1] : ' ';
        bool batchim = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 != 0;
        return s + (batchim ? "은" : "는");
    }

    static object PosObj(Peer p) => new { t = "pos", id = p.Id, n = p.Nick, x = p.X, y = p.Y, d = p.Dir, g = p.Gender, s = p.Spd, ti = p.Title };
    static byte[] Leave(int id) => JsonSerializer.SerializeToUtf8Bytes(new { t = "leave", id });

    // 같은 맵의 다른 사람 모두에게 보냄 (한 명이 느려도 나머지는 기다리지 않게 동시에)
    static Task Broadcast(string room, int except, byte[] msg) =>
        Task.WhenAll(Peers.Values.Where(p => p.Id != except && p.Room == room).Select(p => Send(p, msg)));

    static async Task Send(Peer p, byte[] msg, bool reliable = false)
    {
        if (p.Ws.State != WebSocketState.Open) return;
        // 위치: 받는 쪽이 밀려 있으면(앞 메시지를 아직 보내는 중) 이번 것은 건너뜀 → 느린 사람 때문에 서버가 쌓이지 않음
        // 대전(reliable): 빠지면 전투가 멈추므로 앞 메시지가 끝날 때까지 기다림 (최대 5초)
        if (!await p.SendLock.WaitAsync(reliable ? 5000 : 0)) return;
        try
        {
            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            await p.Ws.SendAsync(msg, WebSocketMessageType.Text, true, cts.Token);
        }
        catch (Exception) { /* 끊긴 연결 → 그 사람 받기 반복이 끝나면서 정리됨 */ }
        finally { p.SendLock.Release(); }
    }

    // 연결 정리: 목록에서 빼고, 있던 맵 사람들에게 지우라고 알림
    static async Task Drop(Peer p)
    {
        if (!Peers.TryRemove(p.Id, out _)) return;
        await BroadcastCount();
        // 대전 중이었으면 상대에게 알림 → 상대는 승리로 끝남
        if (p.Opp != 0 && Peers.TryGetValue(p.Opp, out var opp) && opp.Opp == p.Id)
        {
            opp.Opp = 0;
            await Send(opp, JsonSerializer.SerializeToUtf8Bytes(new { t = "bye" }), true);
        }
        // 결과를 아직 기록하지 않은 대전에서 나감 → 나간 사람 패배 (상대가 이미 결과를 보냈으면 그 결과를 따름)
        var m = p.Match;
        if (m != null && m.Done == 0)
        {
            bool leftIsP = m.P == p;
            string? other = leftIsP ? m.RepF : m.RepP;
            int res = other == "draw" ? 0 : other == "lose" ? (leftIsP ? 1 : 2) : (leftIsP ? 2 : 1);   // 1 = P 승, 2 = F 승
            await Record(m, res);
        }
        if (p.Room.Length > 0) await Broadcast(p.Room, p.Id, Leave(p.Id));
        if (p.Ws.State == WebSocketState.Open)
        {
            try
            {
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(2));
                // 4000 = 다른 탭에서 새로 접속함 → 게임은 이 코드를 받으면 다시 연결하지 않음 (두 탭이 서로 끊는 반복 방지)
                await p.Ws.CloseOutputAsync((WebSocketCloseStatus)4000, "replaced", cts.Token);   // 받기 중인 연결과 겹쳐도 되는 "보내기만" 닫기
            }
            catch (Exception) { }
        }
    }
}
