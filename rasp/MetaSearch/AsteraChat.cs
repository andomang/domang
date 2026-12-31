// ============================================================
// AsteraChat.cs - 포켓몬스터 아스테라 실시간 채팅 (AsteraOnline 의 웹소켓 /ws/astera 위에서 동작)
//   * 받는 메시지: {"t":"chat","ch":"all"|"map","m":"내용"}
//       all = 접속한 모든 트레이너, map = 지금 나와 같은 맵에 있는 트레이너
//   * 보내는 메시지: {"t":"chat", ch, id(접속 번호), n(트레이너 이름), ti(칭호), m(욕설을 가린 내용), at(ms)}
//       들어오자마자 최근 전체 채팅 50줄을 {"t":"chathist", list} 로, 거절하면 {"t":"chatno", why}
//   * 막는 것: 100자 넘는 글, 3초 안에 다시 보내기, 링크(스팸), 채팅 금지된 회원
//     욕설은 * 로 가려서 보내고(ChatFilter), 한 접속에서 3번 걸리면 10분 동안 자동 채팅 금지
//   * 기록: 신고 확인용으로 원문을 astera_chat 표에 7일 보관, 한 시간마다 지난 것 자동 삭제 (개인정보처리방침에 적음)
//     관리자 페이지 "채팅" 메뉴에서 보고, 채팅 금지(astera_chat_ban)를 걸거나 풂 (Program.cs /api/admin/chat)
// ============================================================
using System.Text.Json;
using MetaSearch.Services;

namespace MetaSearch;

public static partial class AsteraOnline
{
    const int ChatMaxLen = 100;            // 한 줄 최대 글자 수
    const int ChatGapMs = 3000;            // 한 사람이 다시 보내기까지 기다릴 시간
    const int ChatHistMax = 50;            // 새로 들어온 사람에게 보여 줄 최근 전체 채팅 줄 수
    const int StrikeMax = 3;               // 욕설이 이만큼 걸리면 자동 금지
    static readonly TimeSpan AutoMute = TimeSpan.FromMinutes(10);
    static readonly LinkedList<object> ChatHist = new();   // 최근 전체 채팅 (lock 으로 지킴)
    static Timer? _chatClean;              // 한 시간마다 7일 지난 기록 지우기 (채팅이 없어도 지워지게)

    // 표 만들기 + 오래된 기록 정리 (서버 켤 때 한 번)
    static void InitChat(System.Data.IDbConnection conn)
    {
        Dapper.SqlMapper.Execute(conn, @"
            CREATE TABLE IF NOT EXISTS astera_chat (
                id SERIAL PRIMARY KEY, userid VARCHAR(50) NOT NULL, nick VARCHAR(20) NOT NULL DEFAULT '',
                ch VARCHAR(5) NOT NULL, room VARCHAR(90) NOT NULL DEFAULT '', msg VARCHAR(200) NOT NULL,
                masked BOOLEAN NOT NULL DEFAULT FALSE, at TIMESTAMP NOT NULL DEFAULT NOW());
            CREATE INDEX IF NOT EXISTS astera_chat_at ON astera_chat (at);
            CREATE TABLE IF NOT EXISTS astera_chat_ban (
                userid VARCHAR(50) PRIMARY KEY, until TIMESTAMP NOT NULL, at TIMESTAMP NOT NULL DEFAULT NOW());
            DELETE FROM astera_chat WHERE at < NOW() - INTERVAL '7 days';");
        _chatClean = new Timer(_ =>
        {
            try { using var c = Db!.OpenConnection(); Dapper.SqlMapper.Execute(c, "DELETE FROM astera_chat WHERE at < NOW() - INTERVAL '7 days'"); }
            catch (Exception ex) { Console.Error.WriteLine("[AsteraChat] 오래된 기록 정리 실패: " + ex.Message); }
        }, null, TimeSpan.FromHours(1), TimeSpan.FromHours(1));
    }

    // 접속할 때: 관리자가 걸어 둔 채팅 금지가 남아 있으면 끝나는 시각 (TickCount64 기준, 없으면 0)
    //   DB 시간대와 상관없게 "남은 초"를 DB 가 계산해서 돌려줌
    static long LoadMute(DbService db, string uid)
    {
        try
        {
            using var conn = db.OpenConnection();
            double? left = Dapper.SqlMapper.ExecuteScalar<double?>(conn,
                "SELECT EXTRACT(EPOCH FROM until - NOW())::float8 FROM astera_chat_ban WHERE userid = @uid AND until > NOW()", new { uid });
            return left is > 0 ? Environment.TickCount64 + (long)(left.Value * 1000) : 0;
        }
        catch (Exception) { return 0; }   // DB 오류면 금지 없음으로 (채팅만 영향)
    }

    /// <summary>관리자 페이지에서 채팅 금지를 걸거나 풀었을 때, 지금 접속 중인 그 회원에게 바로 적용 (secs 0 = 해제)</summary>
    public static void SetMute(string uid, double secs)
    {
        long end = secs > 0 ? Environment.TickCount64 + (long)(secs * 1000) : 0;
        foreach (var p in Peers.Values.Where(p => p.Uid == uid)) { p.MuteEnd = end; p.Strikes = 0; }
    }

    static Task SendChatHistory(Peer me)
    {
        object[] list;
        lock (ChatHist) list = ChatHist.ToArray();
        return list.Length == 0 ? Task.CompletedTask : Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "chathist", list }), true);
    }

    static Task ChatNo(Peer me, string why) => Send(me, JsonSerializer.SerializeToUtf8Bytes(new { t = "chatno", why }), true);

    static async Task OnChat(Peer me, JsonElement o)
    {
        string ch = o.TryGetProperty("ch", out var ce) && ce.ValueKind == JsonValueKind.String && ce.GetString() == "map" ? "map" : "all";
        string raw = o.TryGetProperty("m", out var me2) && me2.ValueKind == JsonValueKind.String ? me2.GetString()! : "";
        // 제어 문자(줄바꿈 포함)는 띄어쓰기로, 여러 칸 띄어쓰기는 한 칸으로
        string text = string.Join(' ', new string(raw.Select(c => char.IsControl(c) ? ' ' : c).ToArray())
            .Split(' ', StringSplitOptions.RemoveEmptyEntries));
        if (text.Length == 0) return;
        if (text.Length > ChatMaxLen) { await ChatNo(me, "한 번에 " + ChatMaxLen + "자까지 보낼 수 있다."); return; }

        long now = Environment.TickCount64;
        if (me.MuteEnd > now)
        {
            long min = (me.MuteEnd - now + 59_999) / 60_000;
            await ChatNo(me, "채팅이 금지된 상태다. (" + (min >= 60 * 24 * 365 ? "기한 없음" : min >= 60 ? (min + 59) / 60 + "시간 남음" : min + "분 남음") + ")");
            return;
        }
        if (now - me.ChatAt < ChatGapMs) { await ChatNo(me, "조금 천천히 보내자. (3초에 한 번)"); return; }
        if (ch == "map" && me.Room.Length == 0) { await ChatNo(me, "맵에 있을 때만 이 맵 채팅을 쓸 수 있다."); return; }
        if (ChatFilter.HasLink(text)) { await ChatNo(me, "채팅에는 링크(주소)를 보낼 수 없다."); return; }
        me.ChatAt = now;

        string shown = ChatFilter.Mask(text, out bool masked);
        string nick = ChatFilter.Mask(me.Nick, out _);   // 트레이너 이름에 욕을 넣어도 채팅에서는 가림
        Log(me, ch, text, masked);

        var msg = new { t = "chat", ch, id = me.Id, n = nick, ti = me.Title, m = shown, at = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() };
        var bytes = JsonSerializer.SerializeToUtf8Bytes(msg);
        if (ch == "all")
        {
            lock (ChatHist) { ChatHist.AddLast(msg); while (ChatHist.Count > ChatHistMax) ChatHist.RemoveFirst(); }
            await Task.WhenAll(Peers.Values.Select(p => Send(p, bytes, true)));
        }
        else await Task.WhenAll(Peers.Values.Where(p => p.Room == me.Room).Select(p => Send(p, bytes, true)));

        // 욕설이 반복되면 자동 금지 (이번 접속 동안만 셈. 오래 막을 사람은 관리자가 DB 금지)
        if (masked && ++me.Strikes >= StrikeMax)
        {
            me.Strikes = 0;
            me.MuteEnd = now + (long)AutoMute.TotalMilliseconds;
            await ChatNo(me, "나쁜 말이 반복되어 " + (int)AutoMute.TotalMinutes + "분 동안 채팅이 금지됐다.");
        }
    }

    // 원문을 7일 기록 (신고 확인용). 실패해도 채팅은 계속
    static void Log(Peer me, string ch, string text, bool masked)
    {
        if (Db == null) return;
        try
        {
            using var conn = Db.OpenConnection();
            Dapper.SqlMapper.Execute(conn,
                "INSERT INTO astera_chat (userid, nick, ch, room, msg, masked) VALUES (@u, @n, @ch, @room, @msg, @masked)",
                new { u = me.Uid, n = me.Nick, ch, room = me.Room, msg = text, masked });
        }
        catch (Exception ex) { Console.Error.WriteLine("[AsteraChat] 기록 실패: " + ex.Message); }
    }
}
