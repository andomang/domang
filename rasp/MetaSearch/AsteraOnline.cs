// ============================================================
// AsteraOnline.cs - 포켓몬스터 아스테라 "다른 트레이너 보기" 실시간 통신 (/ws/astera)
//   로그인한 회원끼리 같은 맵에 있으면 서로의 위치·방향을 주고받아, 게임이 반투명 캐릭터로 그린다.
//   * 웹소켓 1개 = 회원 1명. 같은 회원이 다른 탭으로 또 접속하면 예전 연결을 끊음
//   * 다른 사람에게는 로그인 아이디 대신 접속 번호(id)와 닉네임만 보냄
//   * 메시지는 작은 JSON 한 종류(pos)만 받음. 크기·횟수·값 범위를 검사하고 어긋나면 버림
//   * 상태는 메모리에만 둠 (서버를 다시 켜면 모두 다시 접속). DB 는 쓰지 않음
// Program.cs 에서 app.MapAsteraOnline() 한 줄로 등록 (UseWebSockets 는 그 안에서 켬)
// ============================================================
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using MetaSearch.Services;

namespace MetaSearch;

public static class AsteraOnline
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
        public readonly SemaphoreSlim SendLock = new(1, 1);   // 웹소켓은 동시에 두 번 보낼 수 없어서 순서대로
        public int Count; public long WindowStart;            // 초당 메시지 수 제한용
    }

    static readonly ConcurrentDictionary<int, Peer> Peers = new();
    static int _nextId;
    const int MaxPeers = 300;            // 라즈베리파이 보호: 동시 접속 상한
    const int MaxMsgBytes = 256;         // pos 메시지는 100바이트 남짓
    const int MaxMsgsPerSec = 15;        // 게임은 0.1초마다 바뀐 것만 보냄 → 넉넉한 상한

    // 맵 이름: 게임 맵 키(영문 대문자·숫자·_) + 실내면 "@바깥맵"
    static readonly Regex RoomRe = new(@"^[A-Za-z0-9_]{1,40}(@[A-Za-z0-9_]{0,40})?$", RegexOptions.Compiled);
    static readonly HashSet<string> Dirs = new() { "down", "up", "left", "right" };

    public static void MapAsteraOnline(this WebApplication app)
    {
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
            var me = new Peer { Id = Interlocked.Increment(ref _nextId), Uid = uid, Nick = nick, Ws = ws };
            Peers[me.Id] = me;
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

            try { await OnPos(me, buf.AsMemory(0, len)); }
            catch (JsonException) { /* 형식이 틀린 메시지는 무시 */ }
        }
    }

    // pos 메시지: {"m":"ROUTE1","x":3,"y":5,"d":"down","g":"M"} — m 이 빈 값이면 맵 밖(타이틀 등)
    static async Task OnPos(Peer me, ReadOnlyMemory<byte> data)
    {
        using var doc = JsonDocument.Parse(data);
        var o = doc.RootElement;
        if (o.ValueKind != JsonValueKind.Object) return;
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

    static object PosObj(Peer p) => new { t = "pos", id = p.Id, n = p.Nick, x = p.X, y = p.Y, d = p.Dir, g = p.Gender };
    static byte[] Leave(int id) => JsonSerializer.SerializeToUtf8Bytes(new { t = "leave", id });

    // 같은 맵의 다른 사람 모두에게 보냄 (한 명이 느려도 나머지는 기다리지 않게 동시에)
    static Task Broadcast(string room, int except, byte[] msg) =>
        Task.WhenAll(Peers.Values.Where(p => p.Id != except && p.Room == room).Select(p => Send(p, msg)));

    static async Task Send(Peer p, byte[] msg)
    {
        if (p.Ws.State != WebSocketState.Open) return;
        // 받는 쪽이 밀려 있으면(앞 메시지를 아직 보내는 중) 이번 것은 건너뜀 → 느린 사람 때문에 서버가 쌓이지 않음
        if (!await p.SendLock.WaitAsync(0)) return;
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
