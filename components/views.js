"use client";
import { useEffect, useState } from "react";
import { GeoPanel } from "./geomap";
import { FEATURES, FEATURE_GROUPS } from "@/lib/features";
import { PermissionEditor, useAllowed } from "./management-access";
import { VIEWER_PERMISSIONS, viewerCan } from "@/lib/viewer-permissions";
import { api, fmt, fmtFull, ago, remaining, isBanned, typeInfo, STATUS_TONE, Icon, Badge, Avatar, Switch, Seg, Empty, Skeleton, ErrorBox, SearchBox, Drawer, useUI, useLoad, useDebounced } from "./ui";

/* =========================================================
   ダッシュボード
   ========================================================= */
function Stat({ icon, tone, label, value, onClick, hint }) {
  const colors = { blue: ["var(--blue-soft)", "var(--brand)"], green: ["var(--green-soft)", "var(--green)"], red: ["var(--red-soft)", "var(--red)"], amber: ["var(--amber-soft)", "var(--amber)"], violet: ["var(--violet-soft)", "var(--violet)"] }[tone];
  return (
    <div className={`card stat ${onClick ? "link" : ""}`} onClick={onClick}>
      <div className="label"><span className="ico" style={{ background: colors[0], color: colors[1] }}><Icon name={icon} size={16} /></span>{label}</div>
      <div className="num">{value ?? "-"}</div>
      {hint && <div className="sub">{hint}</div>}
    </div>
  );
}

export function Dashboard({ go, legacy }) {
  const allowed = useAllowed()("stats");
  const { data: d, loading, error, reload } = useLoad(() => allowed ? api("/api/admin/stats") : Promise.resolve(null), [allowed]);
  if (!allowed) return <><div className="grid g4">
    <Stat icon="users" tone="blue" label="ユーザー数" onClick={() => go("users")} />
    <Stat icon="ban" tone="red" label="BAN中アカウント" onClick={() => go("users", { filter: "banned" })} />
    <Stat icon="shield" tone="violet" label="有効なIP/端末BAN" onClick={() => go("bans")} />
    <Stat icon="flag" tone="amber" label="未対応の報告・通報" onClick={() => go("reports")} />
  </div><ErrorBox text="ダッシュボードの詳細を閲覧する権限がありません。" />{legacy}</>;
  if (loading && !d) return <Skeleton rows={5} />;
  if (error) return <ErrorBox text={error} />;
  const s = d.settings || {};
  const stoppedFeatures = FEATURES.filter((f) => s["feature_" + f.key] === false);
  const max = Math.max(1, ...(d.activity || []).map((a) => Number(a.n) || 0));
  const unresolved = (d.openReports || 0) + (d.openUserReports || 0);
  return <>
    {stoppedFeatures.length > 0 && <div className="notice warn"><Icon name="alert" /><span>停止中の機能({stoppedFeatures.length}): {stoppedFeatures.map((f) => f.label).join("・")} <button className="btn sm" style={{ marginLeft: 8 }} onClick={() => go("settings")}>停止設定を開く</button></span></div>}
    <div className="grid g4">
      <Stat icon="users" tone="blue" label="ユーザー数" value={d.users} hint={`公式バッジ ${d.verified ?? "-"}人`} onClick={() => go("users")} />
      <Stat icon="ban" tone="red" label="BAN中アカウント" value={d.banned} onClick={() => go("users", { filter: "banned" })} />
      <Stat icon="shield" tone="violet" label="有効なIP/端末BAN" value={d.ipBans} onClick={() => go("bans")} />
      <Stat icon="flag" tone="amber" label="未対応の報告・通報" value={unresolved} onClick={() => go("reports")} />
    </div>
    <div className="grid g2">
      {d.configured.filter(({ key }) => !key.startsWith("feature_")).map(({ key: k, feature: label, status }) => (
        <div key={k} className="card card-pad row" style={{ justifyContent: "space-between" }}>
          <div style={{ fontWeight: 700 }}>{label}</div>
          <div className="row"><Badge tone={status === "停止" ? "red" : "green"} dot>{status}</Badge><button className="btn sm" onClick={() => go("settings")}>変更</button></div>
        </div>
      ))}
    </div>
    <div className="card card-pad">
      <div className="card-head"><div><h2>管理サイトのログイン履歴</h2><div className="sub">直近5件</div></div><button className="btn sm" onClick={() => go("logs", { kind: "admin" })}>すべて見る</button></div>
      {!d.adminLogins ? <div className="sub">Axiomを読み込めないため表示できません</div> : !d.adminLogins.length ? <div className="sub">記録なし</div> : <div className="stack">{d.adminLogins.map((e, i) => (
        <div key={i} className="row" style={{ gap: 10 }}><Badge tone={e.type === "admin_login_success" ? "green" : "red"} dot>{e.type === "admin_login_success" ? "成功" : "失敗"}</Badge><span className="mono">{e.ip}</span><span className="sub">{[e.country, e.city].filter(Boolean).join(" / ")}</span><span className="sub" style={{ marginLeft: "auto" }}>{ago(e._time)}</span></div>))}</div>}
    </div>
    <div className="card card-pad">
      <div className="card-head"><div><h2>機能の状況</h2><div className="sub">「機能ステータス」で記録した最新の状態</div></div><button className="btn sm" onClick={() => go("status")}>記録・履歴</button></div>
      {!d.featureStatus ? <div className="sub">Axiomを読み込めないため表示できません</div>
        : !d.featureStatus.length ? <div className="row"><Badge tone="green" dot>記録なし(すべて通常)</Badge></div>
        : <div className="row">{d.featureStatus.map((e) => <span key={e.feature} title={e.message || ""} className="row" style={{ gap: 6 }}><b>{e.feature}</b><Badge tone={STATUS_TONE[e.status] || "gray"} dot>{e.status}</Badge><span className="sub">{ago(e._time)}</span></span>)}</div>}
    </div>
    <div className="card card-pad">
      <div className="card-head"><div><h2>直近24時間のアクティビティ</h2><div className="sub">Axiomに保存されたログの集計</div></div><button className="btn sm" onClick={reload}><Icon name="refresh" size={14} />更新</button></div>
      {d.activityError ? <div className="notice warn"><Icon name="info" />Axiomを読み込めません: {d.activityError}</div>
        : !d.activity?.length ? <Empty icon="activity" text="まだログがありません" />
        : <div className="bars">{d.activity.map((a) => { const [label, tone] = typeInfo(a.type); return (
            <div key={a.type} className="bar-row"><span><Badge tone={tone}>{label}</Badge></span><div className="bar"><i style={{ width: `${(a.n / max) * 100}%` }} /></div><b style={{ textAlign: "right" }}>{a.n}</b></div>
          ); })}</div>}
    </div>
  </>;
}

/* =========================================================
   ユーザー
   ========================================================= */
const BAN_PRESETS = [["1時間", 60], ["1日", 1440], ["7日", 10080], ["30日", 43200], ["無期限", -1]];


function PostHogSection({ user, go }) {
  const [days, setDays] = useState(30);
  const { data: d, loading, error, reload } = useLoad(() => api(`/api/admin/posthog?userId=${user.id}&username=${encodeURIComponent(user.username)}&days=${days}`), [user.id, days]);
  const props = d?.person?.properties || {};
  const shown = Object.entries(props).filter(([k]) => !k.startsWith("$") || /^\$(geoip_|initial_)/.test(k));
  const rest = Object.entries(props).filter(([k]) => !shown.some(([a]) => a === k));
  const label = (k) => k.replace(/^\$/, "").replace(/_/g, " ");
  return (
    <section>
      <div className="sec-title">PostHog ユーザー情報</div>
      <div className="row" style={{ marginBottom: 12 }}>
        <Seg value={days} onChange={setDays} options={[[7, "7日"], [30, "30日"], [90, "90日"]]} />
        <button className="btn sm" onClick={reload}><Icon name="refresh" size={14} /></button>
        {d?.personUrl && <a className="btn sm" href={d.personUrl} target="_blank" rel="noreferrer">PostHogで開く</a>}
        <button className="btn sm ghost" onClick={() => go("logs", { username: user.username })}>Axiomのログ</button>
      </div>
      {loading && !d ? <Skeleton rows={3} /> : error ? <ErrorBox text={error} /> : <div className="stack">
        {d.errors?.length > 0 && <div className="notice warn"><Icon name="alert" /><span>一部取得できませんでした: {d.errors.join(" / ")}</span></div>}
        {!d.person && !d.stats?.events && <div className="notice info"><Icon name="info" />このIDのPersonがPostHogにありません。フロントで posthog.identify(user.id) を呼ぶと表示されます。</div>}
        {d.stats && <div className="row">
          <Badge tone="blue">イベント {Number(d.stats.events || 0).toLocaleString()}</Badge>
          <Badge tone="gray">セッション {Number(d.stats.sessions || 0).toLocaleString()}</Badge>
          {d.stats.last_seen && <Badge tone="green" dot>最終 {ago(d.stats.last_seen)}</Badge>}
          {d.person?.created_at && <Badge tone="gray">Person作成 {fmtFull(d.person.created_at)}</Badge>}
        </div>}
        {shown.length > 0 && <div><div className="sub" style={{ marginBottom: 6 }}>Personのプロパティ</div>
          <div className="table-wrap"><table><tbody>{shown.map(([k, v]) => <tr key={k}><td style={{ width: 150, color: "var(--muted)" }}>{label(k)}</td><td className="mono">{typeof v === "object" ? JSON.stringify(v) : String(v)}</td></tr>)}</tbody></table></div></div>}
        {rest.length > 0 && <details><summary className="sub" style={{ cursor: "pointer" }}>その他のプロパティ({rest.length})</summary><pre className="mono" style={{ whiteSpace: "pre-wrap", background: "var(--bg-soft)", padding: 10, borderRadius: 10 }}>{JSON.stringify(Object.fromEntries(rest), null, 2)}</pre></details>}
        {d.ips?.length > 0 && <div><div className="sub" style={{ marginBottom: 6 }}>アクセス元IP(新しい順)</div>
          <div className="table-wrap"><table><tbody>{d.ips.map((r) => <tr key={r.ip}><td className="mono">{r.ip}</td><td>{[r.country, r.city].filter(Boolean).join(" / ") || "-"}</td><td className="sub" style={{ textAlign: "right" }}>{ago(r.last_seen)} ・{r.n}回</td></tr>)}</tbody></table></div></div>}
        {d.devices?.length > 0 && <div><div className="sub" style={{ marginBottom: 6 }}>使用環境</div>
          {d.devices.map((r, i) => <div key={i} className="row" style={{ marginBottom: 4 }}><Badge tone="violet">{r.device || "不明"}</Badge><span>{[r.browser, r.os].filter(Boolean).join(" / ") || "-"}</span><span className="sub" style={{ marginLeft: "auto" }}>{ago(r.last_seen)} ・{r.n}回</span></div>)}</div>}
        {d.top?.length > 0 && <div><div className="sub" style={{ marginBottom: 6 }}>よく見たページ</div><div className="bars">{d.top.slice(0, 8).map((r) => <div key={r.path || "root"} className="bar-row" style={{ gridTemplateColumns: "1fr 44px" }}><span className="mono">{r.path || "/"}</span><b style={{ textAlign: "right" }}>{r.views}</b></div>)}</div></div>}
        {d.recent?.length > 0 && <details><summary className="sub" style={{ cursor: "pointer" }}>最近のアクセス履歴({d.recent.length}件)</summary>
          <div style={{ marginTop: 8 }}>{d.recent.map((r, i) => <div key={i} className="row sub" style={{ gap: 8, flexWrap: "nowrap" }}><span style={{ width: 92, flex: "none" }}>{fmt(r.timestamp)}</span><span className="mono grow">{r.path || r.url}</span><span className="mono">{r.ip || ""}</span></div>)}</div></details>}
      </div>}
    </section>
  );
}

function UserIps({ user, go }) {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const { data: d, loading, error } = useLoad(() => api(`/api/admin/user-ips?userId=${user.id}`), [user.id]);
  const ban = async (ip) => {
    if (!(await confirm({ title: `${ip} をBANしますか?`, body: "このIPからのアクセスを24時間停止します。共有Wi-Fiなどでは他の人も巻き込まれます。", danger: true, okText: "BANする" }))) return;
    try { await api("/api/admin/ip-bans", "POST", { ip, minutes: 1440, reason: `ユーザー ${user.username} のIP` }); toast("IPをBANしました"); } catch (e) { toast(e.message, "err"); }
  };
  return (
    <section>
      <div className="sec-title">IPアドレス履歴(DB)</div>
      {loading && !d ? <Skeleton rows={2} /> : error ? <ErrorBox text={error} /> : <div className="stack">
        <div className="row"><span className="sub">最終ログインIP</span><span className="mono">{d.last_login_ip || "記録なし"}</span></div>
        {!d.ip_list.length ? <div className="sub">アクセスIPの記録がまだありません</div> : d.ip_list.map((x) => (
          <div key={x.ip} className="check" style={{ alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div className="mono">{x.ip}</div>
              <div className="sub">最終 {ago(x.last)} ・初回 {fmt(x.first)} ・{x.n}回</div>
              {d.shared[x.ip] && <div className="row" style={{ gap: 6, marginTop: 4 }}><Badge tone="amber">同じIPのアカウント</Badge>{d.shared[x.ip].map((o) => <button key={o.id} className="btn sm ghost" onClick={() => go("users", { q: o.username })}>{o.username}</button>)}</div>}
            </div>
            <button className="btn sm soft-danger" disabled={!allows("POST ip-bans")} onClick={() => ban(x.ip)}>BAN</button>
          </div>))}
      </div>}
    </section>
  );
}

function DevicesSection({ user, go }) {
  const { toast } = useUI();
  const { data, loading, error } = useLoad(() => api(`/api/admin/user-devices?userId=${user.id}`), [user.id]);
  return (
    <section>
      <div className="sec-title">使った端末・名前の検索</div>
      <div className="row" style={{ marginBottom: 10 }}><button className="btn sm" onClick={() => go("users", { q: user.username, mode: "similar" })}>似た名前のユーザーを探す</button></div>
      {loading && !data ? <div className="sub">読み込み中…</div> : error ? <ErrorBox text={error} /> : !data?.devices?.length ? <div className="sub">端末の記録がありません</div> : (
        <div className="stack">{data.devices.map((d) => {
          const info = d.device_info && typeof d.device_info === "object" ? [d.device_info.platform, d.device_info.language, d.device_info.screen].filter(Boolean).join(" / ") : "";
          return (
            <div key={d.device_hash} className="check" style={{ alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}><div className="mono" style={{ cursor: "pointer" }} title="クリックでコピー" onClick={() => { navigator.clipboard?.writeText(d.device_hash); toast("端末ハッシュをコピーしました"); }}>{String(d.device_hash).slice(0, 20)}…</div><span>{info || "端末情報なし"} ・ 最終 {ago(d.last_login_at)}</span></div>
              <button className="btn sm" onClick={() => go("users", { q: d.device_hash, mode: "device" })}>同じ端末</button>
            </div>);
        })}</div>)}
    </section>
  );
}

function UserPanel({ user: initial, onClose, onChanged, go }) {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const [u, setU] = useState(initial); const [busy, setBusy] = useState(false);
  const banned = isBanned(u);
  const patch = async (p, msg) => {
    setBusy(true);
    try { const j = await api("/api/admin/users", "PATCH", { id: u.id, ...p }); setU(j.user); onChanged(j.user); toast(msg || "更新しました"); }
    catch (e) { toast(e.message, "err"); } finally { setBusy(false); }
  };
  const ban = async (label, minutes) => {
    if (await confirm({ title: `${u.username} をBANしますか?`, body: `期間: ${label}\nこのアカウントのみBANします(IP・端末は「BAN管理」から)。`, danger: true, okText: "BANする" })) patch({ banMinutes: minutes }, "BANしました");
  };
  return (
    <Drawer onClose={onClose} header={<><Avatar name={u.username} src={u.icon_url} size={44} /><div style={{ minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 16 }}>{u.username}</div><div className="mono sub" style={{ cursor: "pointer" }} title="クリックでコピー" onClick={() => { navigator.clipboard?.writeText(u.id); toast("IDをコピーしました"); }}>{u.id}</div></div></>}>
      <section>
        <div className="sec-title">権限・バッジ</div>
        <div className="stack">
          <div className="field"><label>ロール</label>
            <select className="select" value={u.role} disabled={busy || !allows("user-role")} onChange={(e) => patch({ role: e.target.value }, "ロールを変更しました")}>
              <option value="user">user(一般)</option><option value="admin">admin(管理者)</option><option value="developer">developer(開発者)</option>
            </select></div>
          <div className="check"><div><b>公式バッジ</b><span>認証済みマークを表示し、限定投稿を利用可能にします</span></div><Switch checked={!!u.verified} disabled={busy || !allows("user-badge")} onChange={(v) => patch({ verified: v }, v ? "公式バッジを付与しました" : "公式バッジを外しました")} /></div>
        </div>
      </section>
      <section>
        <div className="sec-title">アカウントBAN</div>
        {banned ? (
          <div className="stack">
            <div className="notice err"><Icon name="ban" />BAN中({remaining(u.ban_until).text} / {fmtFull(u.ban_until)}まで)</div>
            <button className="btn" disabled={busy || !allows("account-unban")} onClick={() => patch({ banMinutes: 0 }, "BANを解除しました")}>BANを解除する</button>
          </div>
        ) : (
          <div className="row">{BAN_PRESETS.map(([l, m]) => <button key={l} className="btn sm soft-danger" disabled={busy || !allows("account-ban")} onClick={() => ban(l, m)}>{l}</button>)}</div>
        )}
        <button className="btn primary" style={{ marginTop: 12, width: "100%" }} onClick={() => go("bans", { username: u.username })}><Icon name="shield" size={16} />IP・端末もまとめてBAN(芋づる式)へ</button>
      </section>
      <section>
        <div className="sec-title">ポイント・状態</div>
        <div className="row"><Badge tone="blue">{(u.points ?? 0).toLocaleString()} pt</Badge><Badge tone="gray">BAN {u.ban_count || 0}回</Badge></div>
      </section>
      {allows("management-permissions") && <PermissionEditor key={u.id} user={u} />}
      {allows("user-ips") && <UserIps user={u} go={go} />}
      {allows("user-devices") && <DevicesSection user={u} go={go} />}
      {allows("posthog") && <PostHogSection user={u} go={go} />}
    </Drawer>
  );
}

const SEARCH_MODES = [["auto", "自動判定"], ["name", "ユーザー名"], ["similar", "似た名前"], ["ip", "IP"], ["device", "端末"], ["id", "ID"]];
const MODE_HINT = { auto: "ユーザー名・IP・端末ハッシュ・IDで検索(自動判定)", name: "ユーザー名の一部で検索", similar: "似た名前を探す(表記ゆれ・似た文字も対象)", ip: "IPで検索(203.0.113.10 / 203.0.113. で前方一致)", device: "端末ハッシュ(先頭8文字以上)で検索", id: "ユーザーIDで検索" };
const MODE_NOTE = { similar: "似た名前のユーザー", ip: "このIPを使ったことのあるユーザー(ログイン履歴・過去30日のAxiomログ)", device: "この端末を使ったことのあるユーザー", id: "IDが一致するユーザー" };
const MATCH_JA = { exact: "完全一致", partial: "部分一致", log: "ログ一致", last: "最終IP", list: "IP履歴", device: "端末一致", id: "ID一致" };

export function Users({ go, params }) {
  const [text, setText] = useState(params?.q || ""); const q = useDebounced(text);
  const [filter, setFilter] = useState(params?.filter || "all"); const [sel, setSel] = useState(null);
  const [mode, setMode] = useState(params?.mode || "auto");
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/users?q=${encodeURIComponent(q)}&filter=${filter}&mode=${mode}`), [q, filter, mode]);
  const users = data?.users || [];
  const gmap = new Map((data?.groups || []).map((g) => [g.id, g]));
  const modeSeg = <div className="chips">{SEARCH_MODES.map(([k, l]) => <button key={k} className={`chip-btn ${mode === k ? "on" : ""}`} onClick={() => setMode(k)}>{l}</button>)}</div>;
  const GROUP_COLORS = ["#f0a43a", "#6d4aff", "#12a150", "#2f5bff", "#d946a8", "#0ea5b7"];
  const items = []; const seenG = new Set();
  for (const u of users) { if (u.group && !seenG.has(u.group)) { seenG.add(u.group); items.push({ head: gmap.get(u.group) }); } items.push({ u }); }
  return <>
    <div className="row">
      <SearchBox value={text} onChange={setText} placeholder={MODE_HINT[mode]} />
      {modeSeg}
      <Seg value={filter} onChange={setFilter} options={[["all", "すべて"], ["verified", "公式"], ["staff", "管理者"], ["banned", "BAN中"]]} />
    </div>
    <ErrorBox text={error} />
    {data?.search && data.mode && data.mode !== "name" && <div className="notice info"><Icon name="info" /><span>{MODE_NOTE[data.mode]}: <span className="mono">{data.search}</span>({users.length}件)</span></div>}
    {loading && !data ? <Skeleton rows={6} /> : !users.length ? <div className="card"><Empty icon="users" text="該当するユーザーがいません" /></div> : (
      <div className="table-wrap"><table>
        <thead><tr><th>ユーザー</th><th>権限</th><th>状態</th><th className="hide-sm" style={{ textAlign: "right" }}>ポイント</th></tr></thead>
        <tbody>{items.map((it, i) => it.head ? (
          <tr key={"g" + i} className="grp-head"><td colSpan={4}><div className="row" style={{ gap: 8 }}><Badge tone="amber">裏垢の可能性</Badge><b>{it.head.members}件のアカウントが関連しています</b><span className="sub">{(it.head.reasons || []).join(" / ")}{it.head.strong ? "" : "(IPのみ・確度低)"}</span></div></td></tr>
        ) : ((u) => (
          <tr key={u.id} className={"click" + (u.group ? " grp" : "")} style={u.group ? { "--gc": GROUP_COLORS[(u.group - 1) % GROUP_COLORS.length] } : undefined} onClick={() => setSel(u)}>
            <td><div className="row" style={{ gap: 12, flexWrap: "nowrap" }}><Avatar name={u.username} src={u.icon_url} /><b>{u.username}</b>{u.related && <Badge tone="gray">関連(検索外)</Badge>}{u.score != null && <Badge tone="violet">類似度 {Math.round(u.score * 100)}%</Badge>}{u.matched?.filter((m) => m !== "similar").map((m) => <Badge key={m} tone={m === "exact" ? "green" : "violet"}>{MATCH_JA[m] || m}</Badge>)}{u.verified && <span style={{ color: "var(--brand)", display: "inline-flex" }} title="公式バッジ"><Icon name="badge" size={16} /></span>}</div></td>
            <td><Badge tone={u.role === "developer" ? "violet" : u.role === "admin" ? "blue" : "gray"}>{u.role}</Badge></td>
            <td>{isBanned(u) ? <Badge tone="red" dot>BAN中 {remaining(u.ban_until).text}</Badge> : <Badge tone="green" dot>通常</Badge>}</td>
            <td className="hide-sm" style={{ textAlign: "right" }}>{(u.points ?? 0).toLocaleString()}</td>
          </tr>))(it.u))}</tbody>
      </table></div>
    )}
    {sel && <UserPanel key={sel.id} user={sel} go={go} onClose={() => setSel(null)} onChanged={() => reload()} />}
  </>;
}

/* =========================================================
   BAN管理(IP / 端末 / ユーザー名)
   ========================================================= */
const DURATIONS = [["1時間", 60], ["1日", 1440], ["7日", 10080], ["30日", 43200], ["無期限", 0]];

function UserBanCard({ initialUsername, onDone }) {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const [f, setF] = useState({ username: initialUsername || "", minutes: 1440, reason: "", withIp: allows("ban-ip"), withDevice: allows("ban-device"), cascade: allows("ban-cascade") && allows("ban-device"), ipSource: "both" });
  const [plan, setPlan] = useState(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); setPlan(null); setErr(""); };
  const call = async (dryRun) => { setBusy(true); setErr(""); try { return await api("/api/admin/user-ban", "POST", { ...f, minutes: Number(f.minutes), dryRun }); } finally { setBusy(false); } };
  const preview = () => call(true).then((j) => setPlan(j.plan)).catch((e) => setErr(e.message));
  const run = async () => {
    if (!(await confirm({ title: "BANを実行しますか?", danger: true, okText: "BANを実行", body: plan ? `アカウント ${plan.accounts.length}件 / IP ${plan.ips.length}件 / 端末 ${plan.devices.length}件 をBANします。` : `${f.username} を指定した範囲でBANします。` }))) return;
    try { const j = await call(false); toast(`BAN完了: アカウント${j.result.accounts}件 / IP ${j.result.ips}件 / 端末${j.result.devices}件`); setPlan(null); onDone(); } catch (e) { setErr(e.message); }
  };
  const unban = async () => {
    if (!(await confirm({ title: `${f.username} のBANを解除しますか?`, body: "このユーザー名で作成したIP・端末BANと、同じ端末のアカウントBANをまとめて解除します。", okText: "解除する" }))) return;
    try { const j = await api("/api/admin/user-ban", "DELETE", { username: f.username }); toast(`解除しました(BAN行${j.result.removed}件 / アカウント${j.result.accounts}件)`); setPlan(null); onDone(); } catch (e) { toast(e.message, "err"); }
  };
  const Opt = ({ k, title, desc }) => <div className="check"><div><b>{title}</b><span>{desc}</span></div><Switch checked={f[k]} disabled={!allows({ withIp: "ban-ip", withDevice: "ban-device", cascade: "ban-cascade" }[k]) || (k === "cascade" && !allows("ban-device"))} onChange={(v) => set(k, v)} /></div>;
  return (
    <div className="card card-pad">
      <div className="card-head"><div><h2>ユーザー名でBAN</h2><div className="sub">アカウント・過去のIP・端末をまとめて停止し、同じ端末のアカウントも芋づる式にBANします</div></div></div>
      <div className="grid g3" style={{ marginBottom: 14 }}>
        <div className="field"><label>ユーザー名(完全一致)</label><input className="input" value={f.username} onChange={(e) => set("username", e.target.value)} placeholder="username" /></div>
        <div className="field"><label>期間</label><select className="select" value={f.minutes} onChange={(e) => set("minutes", e.target.value)}>{DURATIONS.map(([l, m]) => <option key={l} value={m}>{l}</option>)}</select></div>
        <div className="field"><label>理由(任意)</label><input className="input" value={f.reason} onChange={(e) => set("reason", e.target.value)} placeholder="スパム投稿 など" /></div>
      </div>
      <div className="stack">
        <Opt k="withIp" title="過去30日のIPもBAN" desc="ユーザーのIP履歴(DB)・PostHogのPerson・Axiomのログから集めます" />
        {f.withIp && <div className="row" style={{ paddingLeft: 4 }}><span className="sub">IPの取得元</span><Seg value={f.ipSource} onChange={(v) => set("ipSource", v)} options={[["both", "すべて"], ["db", "DBのIP履歴"], ["posthog", "PostHog"], ["axiom", "Axiom"]]} /></div>}
        <Opt k="withDevice" title="端末をBAN" desc="この端末からの新規作成・ログインを止めます" />
        <Opt k="cascade" title="同じ端末のアカウントも芋づる式にBAN" desc="共有端末の別アカウントも順にたどります(最大50件)" />
      </div>
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary" disabled={busy || !f.username.trim() || !allows("ban-preview")} onClick={preview}>対象をプレビュー</button>
        {!allows("ban-preview") && allows("POST user-ban") && <button className="btn danger" disabled={busy || !f.username.trim()} onClick={run}>BANを実行</button>}
        <button className="btn soft-danger" disabled={!f.username.trim() || !allows("DELETE user-ban")} onClick={unban}>このユーザーのBANを解除</button>
      </div>
      <div style={{ marginTop: 12 }}><ErrorBox text={err} /></div>
      {plan && (
        <div className="stack" style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
          <div><div className="sec-title">アカウント({plan.accounts.length})</div>{plan.accounts.map((a) => <span key={a.id} className="chip">{a.username}</span>)}</div>
          <div><div className="sec-title">IP({plan.ips.length})</div>{plan.ipDetails?.length ? plan.ipDetails.map((x) => <div key={x.ip} className="row" style={{ gap: 8, margin: "3px 0" }}><span className="chip" style={{ margin: 0 }}>{x.ip}</span><span className="sub">{[x.country, x.city].filter(Boolean).join(" / ")}</span>{x.sources.map((src) => <Badge key={src} tone={src === "PostHog" ? "violet" : src === "DB" ? "green" : "blue"}>{src}</Badge>)}{x.last_seen && <span className="sub">{ago(x.last_seen)}</span>}</div>) : <span className="sub">なし</span>}</div>
          <div><div className="sec-title">端末({plan.devices.length})</div>{plan.devices.length ? plan.devices.map((d) => <span key={d} className="chip">{d}</span>) : <span className="sub">なし</span>}</div>
          {plan.warnings.map((w, i) => <div key={i} className="notice warn"><Icon name="alert" />{w}</div>)}
          <div className="notice info"><Icon name="info" />共有Wi-Fiや携帯回線のIPをBANすると、無関係な人も巻き込みます。</div>
          <div><button className="btn danger" disabled={busy || !allows("POST user-ban")} onClick={run}>この内容でBANを実行</button></div>
        </div>
      )}
    </div>
  );
}

export function Bans({ params }) {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const [kind, setKind] = useState("all"); const [text, setText] = useState("");
  const [ip, setIp] = useState(""); const [min, setMin] = useState(60); const [reason, setReason] = useState("");
  const { data, loading, error, reload } = useLoad(() => allows("ip-bans") ? api("/api/admin/ip-bans") : Promise.resolve(null), [allows("ip-bans")]);
  const bans = (data?.bans || []).filter((b) => (kind === "all" || b.kind === kind || (kind === "ip" && !b.kind)) && (!text || `${b.username || ""} ${b.reason || ""} ${b.ip_hash}`.toLowerCase().includes(text.toLowerCase())));
  const ban = async () => {
    try { await api("/api/admin/ip-bans", "POST", { ip, minutes: Number(min), reason }); toast("IPをBANしました"); setIp(""); reload(); } catch (e) { toast(e.message, "err"); }
  };
  const del = async (b) => {
    if (!(await confirm({ title: "BANを解除しますか?", body: `${b.kind === "device" ? "端末" : "IP"}(${b.ip_hash.slice(0, 14)}…)のBANを解除します。`, okText: "解除する" }))) return;
    try { await api("/api/admin/ip-bans", "DELETE", { ip_hash: b.ip_hash }); toast("解除しました"); reload(); } catch (e) { toast(e.message, "err"); }
  };
  return <>
    {["ban-preview", "POST user-ban", "DELETE user-ban"].some(allows) && <UserBanCard key={params?.username || "x"} initialUsername={params?.username} onDone={reload} />}
    {allows("POST ip-bans") && <div className="card card-pad">
      <div className="card-head"><div><h2>IPアドレスを直接BAN</h2><div className="sub">IPはハッシュ化して保存されます</div></div></div>
      <div className="row">
        <input className="input grow" value={ip} onChange={(e) => setIp(e.target.value)} placeholder="203.0.113.10" />
        <select className="select" style={{ width: 130 }} value={min} onChange={(e) => setMin(e.target.value)}>{[["1時間", 60], ["1日", 1440], ["7日", 10080], ["30日", 43200], ["1年", 525600]].map(([l, m]) => <option key={l} value={m}>{l}</option>)}</select>
        <input className="input grow" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="理由" />
        <button className="btn danger" disabled={!ip.trim()} onClick={ban}>BAN</button>
      </div>
    </div>}
    {allows("ip-bans") && <><div className="row"><SearchBox value={text} onChange={setText} placeholder="ユーザー名・理由で絞り込み" /><Seg value={kind} onChange={setKind} options={[["all", "すべて"], ["ip", "IP"], ["device", "端末"], ["admin_lock", "管理ロック"]]} /></div>
    <ErrorBox text={error} />
    {loading && !data ? <Skeleton /> : !bans.length ? <div className="card"><Empty icon="shield" text="BANはありません" /></div> : (
      <div className="table-wrap"><table>
        <thead><tr><th>種別</th><th>対象</th><th className="hide-sm">理由</th><th>期限</th><th /></tr></thead>
        <tbody>{bans.map((b) => { const r = remaining(b.expires_at); return (
          <tr key={b.ip_hash}>
            <td><Badge tone={b.kind === "device" ? "violet" : b.kind === "admin_lock" ? "amber" : "blue"}>{b.kind === "device" ? "端末" : b.kind === "admin_lock" ? "管理ロック" : "IP"}</Badge></td>
            <td><div><b>{b.username || "(手動)"}</b></div><div className="mono sub">{b.ip_hash.slice(0, 18)}…</div></td>
            <td className="hide-sm" style={{ maxWidth: 280 }}>{b.reason}</td>
            <td><Badge tone={r.tone}>{r.text}</Badge></td>
            <td style={{ textAlign: "right" }}><button className="btn sm" disabled={!allows("DELETE ip-bans")} onClick={() => del(b)}>解除</button></td>
          </tr>); })}</tbody>
      </table></div>
    )}</>}
  </>;
}

/* =========================================================
   報告・通報
   ========================================================= */
function GatherReports() {
  const allows = useAllowed();
  const { toast } = useUI(); const [st, setSt] = useState("open");
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/reports?status=${st}`), [st]);
  const set = async (id, status) => { try { await api("/api/admin/reports", "PATCH", { id, status }); toast("更新しました"); reload(); } catch (e) { toast(e.message, "err"); } };
  const rows = data?.reports || [];
  return <>
    <Seg value={st} onChange={setSt} options={[["open", "未対応"], ["resolved", "対応済み"], ["dismissed", "却下"]]} />
    <ErrorBox text={error} />
    {loading && !data ? <Skeleton /> : !rows.length ? <div className="card"><Empty icon="inbox" text="報告はありません" /></div> : rows.map((r) => (
      <div key={r.id} className="card item">
        <div className="row"><Avatar name={r.username || "?"} size={30} /><b>{r.username || "(退会済み)"}</b><span className="sub" title={fmtFull(r.created_at)}>{ago(r.created_at)}</span>
          <span style={{ marginLeft: "auto" }}><Badge tone={r.status === "open" ? "amber" : r.status === "resolved" ? "green" : "gray"} dot>{r.status === "open" ? "未対応" : r.status === "resolved" ? "対応済み" : "却下"}</Badge></span></div>
        <div className="item-body">{r.content}</div>
        <div className="row">{allows("report-resolved") && r.status !== "resolved" && <button className="btn sm primary" onClick={() => set(r.id, "resolved")}>対応済みにする</button>}{allows("report-dismissed") && r.status !== "dismissed" && <button className="btn sm" onClick={() => set(r.id, "dismissed")}>却下</button>}{allows("report-open") && r.status !== "open" && <button className="btn sm ghost" onClick={() => set(r.id, "open")}>未対応に戻す</button>}</div>
      </div>))}
  </>;
}
function UserReports({ go }) {
  const allows = useAllowed();
  const { toast } = useUI(); const [st, setSt] = useState("open");
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/user-reports?status=${st}`), [st]);
  const resolve = async (id) => { try { await api("/api/admin/user-reports", "PATCH", { id }); toast("対応済みにしました"); reload(); } catch (e) { toast(e.message, "err"); } };
  const rows = data?.reports || [];
  return <>
    <Seg value={st} onChange={setSt} options={[["open", "未対応"], ["resolved", "対応済み"]]} />
    <ErrorBox text={error} />
    {loading && !data ? <Skeleton /> : !rows.length ? <div className="card"><Empty icon="inbox" text="通報はありません" /></div> : rows.map((r) => (
      <div key={r.id} className="card item">
        <div className="row"><Badge tone="red">通報対象</Badge><b>{r.target_name || "(不明)"}</b><span className="sub">通報者: {r.reporter_name || "(不明)"}</span><span className="sub" style={{ marginLeft: "auto" }} title={fmtFull(r.created_at)}>{ago(r.created_at)}</span></div>
        <div className="item-body">{r.reason}</div>
        {r.post_id && <div className="sub">対象の投稿ID: <span className="mono">{r.post_id}</span></div>}
        <div className="row">{allows("PATCH user-reports") && st === "open" && <button className="btn sm primary" onClick={() => resolve(r.id)}>対応済みにする</button>}{r.target_name && <button className="btn sm" onClick={() => go("users", { q: r.target_name })}>ユーザーを開く</button>}{r.target_name && <button className="btn sm soft-danger" onClick={() => go("bans", { username: r.target_name })}>BAN管理へ</button>}</div>
      </div>))}
  </>;
}
export function Reports({ go }) {
  const allows = useAllowed();
  const [tab, setTab] = useState("gather");
  const options = [["gather", "ユーザーからの報告", "reports"], ["user", "ユーザー・投稿の通報", "user-reports"]].filter(([, , key]) => allows(key));
  if (!options.length) return <ErrorBox text="報告・通報を閲覧する権限がありません。" />;
  const current = options.some(([key]) => key === tab) ? tab : options[0]?.[0];
  return <>{options.length > 1 && <Seg value={current} onChange={setTab} options={options} />}{current === "gather" ? <GatherReports /> : <UserReports go={go} />}</>;
}

/* =========================================================
   アクセスログ(Axiom)
   ========================================================= */
const LOG_SKIP = new Set(["_time", "_sysTime", "_rowId", "type", "username", "ip", "ip_hash", "source", "user_id", "device_hash", "country", "region", "city", "feature", "status"]);
const REASON_LABEL = { user_not_found: "ユーザー名が存在しない", wrong_password: "パスワード違い", account_banned: "アカウントBAN中", device_banned: "端末BAN", ip_banned: "IP BAN", rate_limited: "アクセス集中", login_disabled: "ログイン停止中", admin_login_disabled: "管理者ログイン停止中", register_disabled: "新規作成停止中", banned_device_account: "BANアカウントの端末", device_limit: "端末のアカウント上限", username_taken: "ユーザー名が使用済み", invalid_input: "入力不正", error: "その他のエラー" };
const logBadge = (r) => {
  if (r.type === "feature_status") return [`${r.feature || "?"}:${r.status || ""}`, STATUS_TONE[r.status] || "gray"];
  const [l, t] = typeInfo(r.type);
  return ["login_failed", "register_failed", "login_blocked"].includes(r.type) && r.reason ? [`${l}: ${REASON_LABEL[r.reason] || r.reason}`, t] : [l, t];
};
const isIp = (t) => /^(\d{1,3}\.){3}\d{1,3}$/.test(t) || (t.includes(":") && /^[0-9a-f:.]+$/i.test(t));
const readsOf = (r) => {
  let x = r.reads;
  if (typeof x === "string") { try { x = JSON.parse(x); } catch { /* そのまま */ } }
  if (!Array.isArray(x)) return "";
  return [...new Set(x.map((i) => (i && i.table ? `${i.table}${i.query_keys?.length ? `(${[].concat(i.query_keys).join(",")})` : ""}` : "")).filter(Boolean))].join(", ");
};
const detailOf = (r) => {
  const isRead = r.type === "db_read_batch";
  const rest = Object.entries(r).filter(([k, v]) => !LOG_SKIP.has(k) && !(isRead && (k === "reads" || k === "request_count")) && v != null && v !== "").map(([k, v]) => (k === "reason" && REASON_LABEL[v] ? `理由=${REASON_LABEL[v]}` : `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v).slice(0, 90)}`)).join("  ");
  if (!isRead) return rest;
  const t = readsOf(r);
  return `DB読み込み${r.request_count ? ` ${r.request_count}件` : ""}${t ? `: ${t}` : ""}${rest ? "  " + rest : ""}`;
};

export function Logs({ params }) {
  const [kind, setKind] = useState(params?.kind || "login"); const [hours, setHours] = useState(24);
  const [text, setText] = useState(params?.username || ""); const username = useDebounced(text, 500);
  const [auto, setAuto] = useState(false);
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/axiom?kind=${kind}&hours=${hours}&${isIp(username) ? "ip" : "username"}=${encodeURIComponent(username)}`), [kind, hours, username]);
  useEffect(() => { if (!auto) return; const t = setInterval(reload, 20000); return () => clearInterval(t); }, [auto, reload]);
  const rows = data?.rows || [];
  return <>
    <div className="row">
      <Seg value={kind} onChange={setKind} options={[["login", "ログイン"], ["access", "アクセス"], ["activity", "ユーザー操作"], ["error", "エラー"], ["ip", "IP・端末制限"], ["status", "機能ステータス"], ["admin", "管理サイト"]]} />
      <SearchBox value={text} onChange={setText} placeholder="ユーザー名またはIPで絞り込み" />
      <select className="select" style={{ width: 140 }} value={hours} onChange={(e) => setHours(e.target.value)}>{[[1, "直近1時間"], [24, "直近24時間"], [72, "直近3日"], [168, "直近7日"], [720, "直近30日"]].map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select>
      <label className="row sub" style={{ gap: 8 }}><Switch checked={auto} onChange={setAuto} />自動更新</label>
      <button className="btn" onClick={reload}><Icon name="refresh" size={15} />更新</button>
    </div>
    <ErrorBox text={error} />
    {loading && !data ? <Skeleton rows={6} /> : !rows.length ? <div className="card"><Empty icon="list" text="該当するログがありません" /></div> : (
      <div className="table-wrap"><table>
        <thead><tr><th>時刻</th><th>種別</th><th>ユーザー</th><th>IP</th><th className="hide-sm">詳細</th></tr></thead>
        <tbody>{rows.map((r, i) => { const [label, tone] = logBadge(r); return (
          <tr key={i}>
            <td style={{ whiteSpace: "nowrap" }} title={fmtFull(r._time)}>{fmt(r._time)}</td>
            <td><Badge tone={tone}>{label}</Badge></td>
            <td>{r.username || (r.type === "db_read_batch" || r.type === "access" ? <span className="sub">未ログイン</span> : "")}</td>
            <td className="mono">{r.ip || ""}{r.country ? <div className="sub">{[r.country, r.city].filter(Boolean).join(" / ")}</div> : null}</td>
            <td className="sub mono hide-sm" style={{ maxWidth: 380 }}>{detailOf(r)}</td>
          </tr>); })}</tbody>
      </table></div>
    )}
    <div className="sub">最大300件まで表示します。</div>
  </>;
}

/* =========================================================
   停止設定
   ========================================================= */
function Control({ title, desc, enabledKey, msgKey, s, put, warn }) {
  const allows = useAllowed();
  const { confirm } = useUI(); const on = s[enabledKey] !== false;
  const [msg, setMsg] = useState(s[msgKey] || ""); const dirty = msg !== (s[msgKey] || "");
  const toggle = async (v) => {
    if (!v && !(await confirm({ title: `${title}を停止しますか?`, body: warn || "一般ユーザーは利用できなくなります。admin / developer は影響を受けません。", danger: true, okText: "停止する" }))) return;
    put(enabledKey, v);
  };
  return (
    <div className="card card-pad stack">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "nowrap" }}>
        <div><div className="row"><h2 style={{ fontSize: 16 }}>{title}</h2><Badge tone={on ? "green" : "red"} dot>{on ? "稼働中" : "停止中"}</Badge></div><div className="sub" style={{ marginTop: 4 }}>{desc}</div></div>
        <Switch checked={on} disabled={!allows("setting:" + enabledKey)} onChange={toggle} />
      </div>
      <div className="field"><label>停止中にユーザーへ表示するメッセージ</label>
        <div className="row" style={{ flexWrap: "nowrap" }}><input className="input" value={msg} disabled={!allows("setting:" + msgKey)} onChange={(e) => setMsg(e.target.value)} placeholder="メンテナンス中です" /><button className="btn primary" disabled={!dirty || !allows("setting:" + msgKey)} onClick={() => put(msgKey, msg)}>保存</button></div></div>
    </div>
  );
}
function FeatureSettings({ s, put }) {
  const allows = useAllowed();
  const { confirm } = useUI();
  const [drafts, setDrafts] = useState({});
  const stopped = FEATURES.filter((f) => s["feature_" + f.key] === false && allows("setting:feature_" + f.key));
  const toggle = async (f, v) => {
    if (!v && !(await confirm({ title: `「${f.label}」を停止しますか?`, danger: true, okText: "停止する", body: `${f.desc}\n一般ユーザーはこの機能を使えなくなります(admin / developer は影響を受けません)。停止は機能ステータスにも自動で記録されます。` }))) return;
    put("feature_" + f.key, v);
  };
  const resumeAll = async () => {
    if (!(await confirm({ title: `停止中の${stopped.length}機能をすべて再開しますか?`, okText: "すべて再開" }))) return;
    for (const f of stopped) await put("feature_" + f.key, true);
  };
  return (
    <div className="card card-pad">
      <div className="card-head">
        <div><h2>機能ごとの設定</h2><div className="sub">停止した機能は、利用者の操作を拒否します。停止・再開はAxiomの「機能ステータス」に自動で記録されます</div></div>
        {stopped.length > 0 && <button className="btn sm" onClick={resumeAll}>停止中をすべて再開({stopped.length})</button>}
      </div>
      {FEATURE_GROUPS.map((g) => (
        <div key={g} style={{ marginTop: 14 }}>
          <div className="sec-title">{g}</div>
          {FEATURES.filter((f) => f.group === g).map((f) => {
            const on = s["feature_" + f.key] !== false; const mk = `feature_${f.key}_message`; const cur = drafts[mk] ?? (s[mk] || "");
            return (
              <div key={f.key} className={`feat ${on ? "" : "off"}`}>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 8 }}><b>{f.label}</b>{!on && <Badge tone="red" dot>停止中</Badge>}</div>
                  <div className="sub">{f.desc}</div>
                  {!on && <div className="row" style={{ marginTop: 8, flexWrap: "nowrap" }}>
                    <input className="input" value={cur} disabled={!allows("setting:" + mk)} onChange={(e) => setDrafts({ ...drafts, [mk]: e.target.value })} placeholder="停止中に表示するメッセージ(空欄なら既定の文)" />
                    <button className="btn sm primary" disabled={cur === (s[mk] || "") || !allows("setting:" + mk)} onClick={() => put(mk, cur)}>保存</button>
                  </div>}
                </div>
                <Switch checked={on} disabled={!allows("setting:feature_" + f.key)} onChange={(v) => toggle(f, v)} />
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function Settings() {
  const allows = useAllowed();
  const { toast } = useUI();
  const { data, loading, error, reload } = useLoad(() => api("/api/admin/settings"));
  const put = async (key, value) => { try { await api("/api/admin/settings", "PUT", { key, value }); toast("保存しました"); reload(); } catch (e) { toast(e.message, "err"); } };
  if (loading && !data) return <Skeleton rows={3} />;
  if (error) return <ErrorBox text={error} />;
  const s = data.settings || {};
  return <>
    {s.server_enabled === false && <div className="notice err"><Icon name="alert" />サーバー全体を停止中です。Gather APIへのすべての通信が拒否されています。</div>}
    <Control title="ログイン" desc="停止すると一般ユーザーはログインできません(ログイン済みセッションはそのまま使えます)" enabledKey="login_enabled" msgKey="login_disabled_message" s={s} put={put} />
    <Control title="新規アカウント作成" desc="停止すると新しいアカウントを作れません(BAN中のアカウント・BAN端末からは、この設定に関係なく作成できません)" enabledKey="register_enabled" msgKey="register_disabled_message" s={s} put={put} />
    <Control title="管理者のログイン" desc="停止すると admin / developer もGatherにログインできなくなります(管理サイトは使えます)" enabledKey="admin_login_enabled" msgKey="admin_login_disabled_message" s={s} put={put} warn="admin / developer もGatherにログインできなくなります。管理サイトからいつでも再開できます。" />
    <Control title="サーバー全体(全通信を拒否)" desc="停止するとGather APIへのすべてのリクエスト(ログイン済みの利用・読み込み・IP確認を含む)を拒否し、メンテナンス表示にします" enabledKey="server_enabled" msgKey="server_disabled_message" s={s} put={put} warn="Gather APIへのすべての通信が拒否され、全ユーザーが利用できなくなります。管理サイトは使えるので、ここから再開できます。" />
    <FeatureSettings s={s} put={put} />
    <section className="card card-pad">
      <div className="card-head"><h2>閲覧専用の表示範囲</h2></div>
      {Object.entries(VIEWER_PERMISSIONS).map(([key, { label }]) => (
        <label className="feat" key={key}>
          <span>{label}</span>
          <input type="checkbox" checked={viewerCan(s, key)} disabled={loading || !allows("setting:" + key)}
            onChange={(event) => put(key, event.target.checked)} />
        </label>
      ))}
    </section>
    <div className="notice info"><Icon name="info" />変更はGather APIに反映されます(最大5秒ほどの遅れがあります)。停止・再開はAxiomの機能ステータスにも自動で記録されます。</div>
  </>;
}


/* =========================================================
   アクセスマップ(PostHog GeoIP)
   ========================================================= */
export function Geo({ go }) {
  const [mode, setMode] = useState("japan"); const [days, setDays] = useState(30); const [anon, setAnon] = useState(true);
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/geo?days=${days}`), [days]);
  const rows = (data?.rows || []).filter((r) => anon || r.username);
  const total = rows.reduce((a, r) => a + r.n, 0); const users = new Set(rows.map((r) => r.uid)).size;
  return <>
    <div className="row">
      <Seg value={mode} onChange={setMode} options={[["japan", "日本(都道府県)"], ["world", "世界"]]} />
      <Seg value={days} onChange={setDays} options={[[7, "7日"], [30, "30日"], [90, "90日"]]} />
      <label className="row sub" style={{ gap: 8 }}><Switch checked={anon} onChange={setAnon} />匿名アクセスを含める</label>
      <button className="btn" onClick={reload}><Icon name="refresh" size={15} />更新</button>
      {data && <span className="sub" style={{ marginLeft: "auto" }}>{total.toLocaleString()}アクセス / {users}人(ユーザー)</span>}
    </div>
    <ErrorBox text={error} />
    {data && data.unresolved > 0 && data.resolved === 0 && <div className="notice warn"><Icon name="alert" /><span>PostHogのIDとSupabaseのユーザーを紐づけられず、すべて匿名になっています。PostHog側のID例: <span className="mono">{(data.unresolvedSample || []).join(" / ")}</span><br />フロントで <span className="mono">posthog.identify(user.id)</span> が呼ばれているか、IDの形式をご確認ください。</span></div>}
    {data && data.resolved > 0 && data.unresolved > 0 && <div className="sub">ユーザーに紐づけられなかった匿名アクセス: {data.unresolved}件(未ログイン・identify前のアクセスなど)</div>}
    {loading && !data ? <Skeleton rows={6} /> : data && <GeoPanel rows={rows} mode={mode} onOpenUser={(name) => go("users", { q: name })} />}
  </>;
}

/* =========================================================
   機能ステータス(Axiomにログを残す)
   ========================================================= */
const FEATURE_LIST = ["いいね", "リポスト", "ブックマーク", "投稿", "返信", "DM", "フォロー", "通知", "チャット", "ポイント・スタンプ", "画像アップロード", "アンケート", "ログイン", "管理者ログイン", "新規アカウント作成", "サーバー全体"];
const STATUS_LIST = ["停止", "復旧", "不具合", "調査中", "メンテナンス"];
export function Status() {
  const allows = useAllowed();
  const { toast } = useUI();
  const [f, setF] = useState({ feature: "いいね", custom: "", status: "停止", message: "" }); const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useLoad(() => allows("status-log") ? api("/api/admin/status-log") : Promise.resolve(null), [allows("status-log")]);
  const feature = f.feature === "__other" ? f.custom.trim() : f.feature;
  const submit = async () => {
    setBusy(true);
    try { await api("/api/admin/status-log", "POST", { feature, status: f.status, message: f.message }); toast(`Axiomに記録しました: ${feature} ${f.status}`); setF({ ...f, message: "" }); setTimeout(reload, 1800); }
    catch (e) { toast(e.message, "err"); } finally { setBusy(false); }
  };
  const quick = (feat, status) => setF({ feature: FEATURE_LIST.includes(feat) ? feat : "__other", custom: feat, status, message: "" });
  return <>
    {allows("POST status-log") && <div className="card card-pad">
      <div className="card-head"><div><h2>機能ステータスを記録</h2><div className="sub">「いいねが停止しました」「復旧しました」などをAxiomにログとして残します(機能そのものは操作しません)</div></div></div>
      <div className="grid g3" style={{ marginBottom: 12 }}>
        <div className="field"><label>機能</label>
          <select className="select" value={f.feature} onChange={(e) => setF({ ...f, feature: e.target.value })}>{FEATURE_LIST.map((x) => <option key={x}>{x}</option>)}<option value="__other">その他(自由入力)</option></select></div>
        {f.feature === "__other" ? <div className="field"><label>機能名</label><input className="input" value={f.custom} onChange={(e) => setF({ ...f, custom: e.target.value })} placeholder="例: ランキング" /></div> : <div />}
        <div className="field"><label>状態</label><Seg value={f.status} onChange={(v) => setF({ ...f, status: v })} options={STATUS_LIST.map((x) => [x, x])} /></div>
      </div>
      <div className="field"><label>メッセージ(任意・300文字まで)</label><input className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="例: データベース障害のため一時停止 / 原因を修正して復旧" /></div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn primary" disabled={busy || !feature} onClick={submit}>{busy ? "記録中…" : `「${feature || "?"}」を「${f.status}」として記録`}</button>
      </div>
    </div>}
    {allows("status-log") && <><div className="card card-pad">
      <div className="card-head"><h2>サービスの稼働設定</h2><button className="btn sm" onClick={reload}><Icon name="refresh" size={14} />更新</button></div>
      {data?.configured && <div className="grid g3">{data.configured.map(({ key, feature, status }) => (
        <div key={key} className="check"><b>{feature}</b><Badge tone={status === "停止" ? "red" : "green"} dot>{status}</Badge></div>
      ))}</div>}
    </div>
    <div className="card card-pad">
      <div className="card-head"><h2>機能ごとの最新記録</h2></div>
      <ErrorBox text={error} />
      <ErrorBox text={data?.historyError} />
      {loading && !data ? <Skeleton rows={3} /> : !data?.current?.length ? <Empty icon="activity" text="まだ記録がありません" /> : (
        <div className="grid g3">{data.current.map((e) => (
          <div key={e.feature} className="check" style={{ alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}><b>{e.feature}</b><div className="row" style={{ gap: 6, marginTop: 4 }}><Badge tone={STATUS_TONE[e.status] || "gray"} dot>{e.status}</Badge><span className="sub">{ago(e._time)}</span></div>{e.message && <span style={{ display: "block", marginTop: 4 }}>{e.message}</span>}</div>
            <button className="btn sm" disabled={!allows("POST status-log")} onClick={() => quick(e.feature, e.status === "復旧" ? "停止" : "復旧")}>{e.status === "復旧" ? "停止を記録" : "復旧を記録"}</button>
          </div>))}</div>)}
    </div>
    <div className="card card-pad">
      <div className="card-head"><h2>履歴</h2></div>
      {loading && !data ? <Skeleton rows={4} /> : !data?.events?.length ? <Empty icon="list" text="履歴はありません" /> : (
        <div className="stack">{data.events.slice(0, 60).map((e, i) => (
          <div key={i} className="row" style={{ gap: 10, flexWrap: "nowrap", alignItems: "flex-start" }}>
            <span className="sub" style={{ width: 96, flex: "none" }} title={fmtFull(e._time)}>{fmt(e._time)}</span>
            <Badge tone={STATUS_TONE[e.status] || "gray"} dot>{e.status}</Badge><b>{e.feature}</b><span className="sub grow">{e.message}</span>
          </div>))}</div>)}
    </div>
    </>}
  </>;
}


/* =========================================================
   投稿(管理アカウントとして)
   ========================================================= */
export function PostAs() {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const [uid, setUid] = useState(""); const [content, setContent] = useState(""); const [img, setImg] = useState("");
  const [limited, setLimited] = useState(false); const [notify, setNotify] = useState(allows("post-notify")); const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/post${uid ? `?userId=${encodeURIComponent(uid)}` : ""}`), [uid]);
  const accounts = data?.accounts || [];
  const acct = accounts.find((a) => a.id === uid) || accounts[0];
  useEffect(() => { if (!uid && accounts[0]) setUid(accounts[0].id); }, [accounts]); // eslint-disable-line
  const submit = async () => {
    if (!(await confirm({ title: `${acct.username} として投稿しますか?`, okText: "投稿する", body: <div className="post-prev">{content.slice(0, 300)}{content.length > 300 ? "…" : ""}{img && <div className="sub" style={{ marginTop: 8 }}>画像: {img}</div>}</div> }))) return;
    setBusy(true);
    try {
      const j = await api("/api/admin/post", "POST", { userId: acct.id, content, image_url: img || null, is_limited: limited && allows("post-limited"), notify: notify && allows("post-notify") });
      toast(`投稿しました(フォロワー通知 ${j.notified}件)${j.limitedIgnored ? " ※認証済みでないため限定投稿は無効" : ""}`);
      setContent(""); setImg(""); reload();
    } catch (e) { toast(e.message, "err"); } finally { setBusy(false); }
  };
  const del = async (p) => {
    if (!(await confirm({ title: "この投稿を削除しますか?", danger: true, okText: "削除する", body: <div className="post-prev">{(p.content || "").slice(0, 200)}</div> }))) return;
    try { await api("/api/admin/post", "DELETE", { id: p.id, userId: acct.id }); toast("削除しました"); reload(); } catch (e) { toast(e.message, "err"); }
  };
  if (loading && !data) return <Skeleton rows={4} />;
  if (error) return <ErrorBox text={error} />;
  if (!acct) return <div className="card"><Empty icon="edit" text="投稿できるアカウントが見つかりません(ADMIN_POST_USER_IDS を確認してください)" /></div>;
  return <>
    <div className="card card-pad stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 12, flexWrap: "nowrap" }}><Avatar name={acct.username} src={acct.icon_url} size={44} /><div><div style={{ fontWeight: 800 }}>{acct.username} {acct.verified && <Badge tone="blue">公式</Badge>}</div><div className="sub mono">{acct.id}</div></div></div>
        {accounts.length > 1 && <select className="select" style={{ width: 200 }} value={acct.id} onChange={(e) => setUid(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.username}</option>)}</select>}
      </div>
      <div className="field"><label>投稿内容</label><textarea className="input" value={content} onChange={(e) => setContent(e.target.value)} placeholder="いまどうしてる?" /><div className="sub" style={{ textAlign: "right" }}>{content.length.toLocaleString()} / 100,000</div></div>
      <div className="field"><label>画像URL(任意)</label><input className="input" value={img} onChange={(e) => setImg(e.target.value)} placeholder="https://..." /></div>
      <div className="grid g2">
        <div className="check"><div><b>限定投稿</b><span>{acct.verified ? "認証済みユーザーだけに公開" : "このアカウントは認証済みでないため無効です"}</span></div><Switch checked={limited && !!acct.verified} disabled={!acct.verified || !allows("post-limited")} onChange={setLimited} /></div>
        <div className="check"><div><b>フォロワーに通知</b><span>通常の投稿と同じ通知を送ります</span></div><Switch checked={notify} disabled={!allows("post-notify")} onChange={setNotify} /></div>
      </div>
      <div><button className="btn primary" disabled={busy || !allows("POST post") || (!content.trim() && !img.trim())} onClick={submit}><Icon name="edit" size={16} />{acct.username} として投稿</button></div>
    </div>
    <div className="card card-pad">
      <div className="card-head"><div><h2>最近の投稿</h2><div className="sub">このアカウントの直近20件</div></div><button className="btn sm" onClick={reload}><Icon name="refresh" size={14} /></button></div>
      {!data.posts?.length ? <Empty icon="inbox" text="投稿はまだありません" /> : <div className="stack">{data.posts.map((p) => (
        <div key={p.id} className="check" style={{ alignItems: "flex-start" }}>
          <div style={{ minWidth: 0 }}><div className="row" style={{ gap: 6 }}><span className="sub" title={fmtFull(p.created_at)}>{ago(p.created_at)}</span>{p.is_limited && <Badge tone="violet">限定</Badge>}<Badge tone="gray">閲覧 {p.views || 0}</Badge></div><div className="post-prev" style={{ marginTop: 4 }}>{(p.content || "").slice(0, 200)}{(p.content || "").length > 200 ? "…" : ""}</div>{p.image_url && <div className="sub mono" style={{ wordBreak: "break-all" }}>{p.image_url}</div>}</div>
          <button className="btn sm soft-danger" disabled={!allows("DELETE post")} onClick={() => del(p)}><Icon name="trash" size={14} /></button>
        </div>))}</div>}
    </div>
  </>;
}


/* =========================================================
   分析(Axiom + DBのIP履歴)
   ========================================================= */
function StackedBars({ rows, series, height = 170 }) {
  const W = 900, pad = { l: 34, r: 8, t: 10, b: 26 };
  if (!rows.length) return <Empty icon="chart" text="データがありません" />;
  const max = Math.max(1, ...rows.map((r) => series.reduce((a, s) => a + (r[s.key] || 0), 0)));
  const bw = (W - pad.l - pad.r) / rows.length; const h = height - pad.t - pad.b;
  const step = Math.ceil(rows.length / 8);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} style={{ width: "100%", height: "auto" }}>
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={pad.t + h * (1 - t)} y2={pad.t + h * (1 - t)} stroke="#e7e9ee" /><text x={pad.l - 6} y={pad.t + h * (1 - t) + 4} fontSize="11" textAnchor="end" fill="#6b7385">{Math.round(max * t)}</text></g>)}
      {rows.map((r, i) => { let y = pad.t + h; const x = pad.l + i * bw + bw * 0.15;
        return <g key={i}>
          {series.map((s) => { const v = r[s.key] || 0; const hh = (v / max) * h; y -= hh; return hh > 0 ? <rect key={s.key} x={x} y={y} width={bw * 0.7} height={hh} fill={s.color} rx="2"><title>{`${fmt(r.t)}  ${s.label}: ${v}`}</title></rect> : null; })}
          {i % step === 0 && <text x={x + bw * 0.35} y={height - 8} fontSize="11" textAnchor="middle" fill="#6b7385">{new Date(r.t).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit" })}</text>}
        </g>; })}
    </svg>
  );
}

export function Analytics({ go }) {
  const allows = useAllowed();
  const { toast, confirm } = useUI(); const [hours, setHours] = useState(24);
  const { data: d, loading, error, reload } = useLoad(() => api(`/api/admin/analytics?hours=${hours}`), [hours]);
  const banIp = async (ip) => {
    if (!(await confirm({ title: `${ip} をBANしますか?`, body: "このIPからのアクセスを24時間停止します。", danger: true, okText: "BANする" }))) return;
    try { await api("/api/admin/ip-bans", "POST", { ip, minutes: 1440, reason: "ログイン失敗が多数(分析画面から)" }); toast("IPをBANしました"); } catch (e) { toast(e.message, "err"); }
  };
  if (loading && !d) return <Skeleton rows={6} />;
  if (error) return <ErrorBox text={error} />;
  const t = d.totals || {}; const num = (v) => Number(v || 0).toLocaleString();
  const cards = [["access", "アクセス", "blue", "activity"], ["users", "アクティブユーザー", "green", "users"], ["login_ok", "ログイン成功", "green", "check"], ["login_fail", "ログイン失敗", "amber", "alert"], ["registered", "新規登録", "violet", "users"], ["errors", "APIエラー", "red", "alert"], ["posts", "投稿", "blue", "edit"], ["likes", "いいね", "green", "badge"]];
  return <>
    <div className="row"><Seg value={hours} onChange={setHours} options={[[6, "6時間"], [24, "24時間"], [72, "3日"], [168, "7日"]]} /><button className="btn" onClick={reload}><Icon name="refresh" size={15} />更新</button><button className="btn primary" onClick={() => go("ai", { prompt: `直近${hours}時間のログを分析して、不審な点・エラー・ログイン失敗の傾向と、取るべき対応を教えてください。` })}><Icon name="sparkle" size={15} />AIで分析</button></div>
    {d.errors?.length > 0 && <div className="notice warn"><Icon name="alert" /><span>一部のログを取得できませんでした: {d.errors[0]}{d.errors.length > 1 ? ` ほか${d.errors.length - 1}件` : ""}</span></div>}
    <div className="grid g4">{cards.map(([k, label, tone, icon]) => <Stat key={k} icon={icon} tone={tone} label={label} value={num(t[k])} />)}</div>
    <div className="card card-pad"><div className="card-head"><div><h2>アクセス数の推移</h2><div className="sub">{d.bin}ごと</div></div></div><StackedBars rows={d.timeline} series={[{ key: "access", color: "#2f5bff", label: "アクセス" }]} /></div>
    <div className="card card-pad"><div className="card-head"><div><h2>ログイン・エラー・投稿の推移</h2><div className="sub"><span style={{ color: "#12a150" }}>■</span> ログイン成功 <span style={{ color: "#e0a21e" }}>■</span> ログイン失敗 <span style={{ color: "#dc2f3f" }}>■</span> APIエラー <span style={{ color: "#8b5cf6" }}>■</span> 投稿</div></div></div>
      <StackedBars rows={d.timeline} series={[{ key: "login_ok", color: "#12a150", label: "ログイン成功" }, { key: "login_fail", color: "#e0a21e", label: "ログイン失敗" }, { key: "errors", color: "#dc2f3f", label: "APIエラー" }, { key: "posts", color: "#8b5cf6", label: "投稿" }]} /></div>
    <div className="grid g2">
      <div className="card card-pad"><div className="card-head"><h2>よく使われる操作</h2></div>
        {!d.actions.length ? <Empty icon="list" text="データなし" /> : <div className="table-wrap" style={{ boxShadow: "none" }}><table><thead><tr><th>操作</th><th style={{ textAlign: "right" }}>回数</th><th className="hide-sm" style={{ textAlign: "right" }}>平均</th><th className="hide-sm" style={{ textAlign: "right" }}>最大</th></tr></thead><tbody>{d.actions.map((r) => <tr key={r.action}><td className="mono">{r.action}</td><td style={{ textAlign: "right" }}>{num(r.n)}</td><td className="hide-sm" style={{ textAlign: "right" }}>{Math.round(r.avg_ms || 0)}ms</td><td className="hide-sm" style={{ textAlign: "right" }}>{Math.round(r.max_ms || 0)}ms</td></tr>)}</tbody></table></div>}</div>
      <div className="card card-pad"><div className="card-head"><h2>エラーの内訳</h2></div>
        {!d.errorsBy.length ? <Empty icon="check" text="エラーはありません" /> : <div className="table-wrap" style={{ boxShadow: "none" }}><table><thead><tr><th>操作</th><th>HTTP</th><th style={{ textAlign: "right" }}>回数</th></tr></thead><tbody>{d.errorsBy.map((r, i) => <tr key={i}><td className="mono">{r.action || "-"}</td><td><Badge tone="red">{r.status}</Badge></td><td style={{ textAlign: "right" }}>{num(r.n)}</td></tr>)}</tbody></table></div>}</div>
    </div>
    <div className="grid g2">
      <div className="card card-pad"><div className="card-head"><div><h2>ログイン失敗の理由</h2><div className="sub">どんな理由で失敗しているか</div></div></div>
        {!d.loginReasons?.length ? <Empty icon="check" text="該当なし(APIの新しい版を反映すると記録されます)" /> : <div className="bars">{d.loginReasons.map((r) => <div key={r.reason || "-"} className="bar-row" style={{ gridTemplateColumns: "150px 1fr 44px" }}><span>{REASON_LABEL[r.reason] || r.reason || "不明"}</span><div className="bar"><i style={{ width: `${(r.n / Math.max(1, d.loginReasons[0].n)) * 100}%` }} /></div><b style={{ textAlign: "right" }}>{r.n}</b></div>)}</div>}</div>
      <div className="card card-pad"><div className="card-head"><div><h2>新規作成の失敗理由</h2><div className="sub">端末BAN・上限・重複など</div></div></div>
        {!d.registerReasons?.length ? <Empty icon="check" text="該当なし" /> : <div className="bars">{d.registerReasons.map((r) => <div key={r.reason || "-"} className="bar-row" style={{ gridTemplateColumns: "150px 1fr 44px" }}><span>{REASON_LABEL[r.reason] || r.reason || "不明"}</span><div className="bar"><i style={{ width: `${(r.n / Math.max(1, d.registerReasons[0].n)) * 100}%` }} /></div><b style={{ textAlign: "right" }}>{r.n}</b></div>)}</div>}</div>
    </div>
    <div className="grid g2">
      <div className="card card-pad"><div className="card-head"><h2>アクセスの多いIP</h2></div>
        {!d.topIps.length ? <Empty icon="globe" text="データなし" /> : <div className="table-wrap" style={{ boxShadow: "none" }}><table><thead><tr><th>IP</th><th style={{ textAlign: "right" }}>回数</th><th style={{ textAlign: "right" }}>ユーザー</th></tr></thead><tbody>{d.topIps.map((r) => <tr key={r.ip}><td className="mono">{r.ip}</td><td style={{ textAlign: "right" }}>{num(r.n)}</td><td style={{ textAlign: "right" }}>{r.users}</td></tr>)}</tbody></table></div>}</div>
      <div className="card card-pad"><div className="card-head"><div><h2>ログイン失敗が多いIP</h2><div className="sub">3回以上(総当たりの疑い)</div></div></div>
        {!d.failIps.length ? <Empty icon="check" text="該当なし" /> : <div className="table-wrap" style={{ boxShadow: "none" }}><table><thead><tr><th>IP</th><th style={{ textAlign: "right" }}>失敗</th><th className="hide-sm" style={{ textAlign: "right" }}>名前数</th><th /></tr></thead><tbody>{d.failIps.map((r) => <tr key={r.ip}><td className="mono">{r.ip}<div className="sub">{ago(r.last)}</div></td><td style={{ textAlign: "right" }}>{num(r.n)}</td><td className="hide-sm" style={{ textAlign: "right" }}>{r.names}</td><td style={{ textAlign: "right" }}><button className="btn sm soft-danger" disabled={!allows("POST ip-bans")} onClick={() => banIp(r.ip)}>BAN</button></td></tr>)}</tbody></table></div>}</div>
    </div>
    <div className="grid g2">
      <div className="card card-pad"><div className="card-head"><div><h2>複数アカウントで使われているIP</h2><div className="sub">サブ垢・多重登録の手がかり(DBのIP履歴)</div></div></div>
        {d.dbError ? <div className="notice warn"><Icon name="alert" />{d.dbError}</div> : !d.shared.length ? <Empty icon="check" text="該当なし" /> : <div className="stack">{d.shared.map((r) => <div key={r.ip} className="check" style={{ alignItems: "flex-start" }}><div><div className="mono">{r.ip}</div><div className="row" style={{ gap: 4, marginTop: 4 }}>{r.users.slice(0, 8).map((u) => <button key={u.id} className="btn sm ghost" onClick={() => go("users", { q: u.username })}>{u.username}</button>)}</div></div><Badge tone="amber">{r.users.length}人</Badge></div>)}</div>}</div>
      <div className="card card-pad"><div className="card-head"><div><h2>多数のIPを使うユーザー</h2><div className="sub">5個以上(回線切替・VPNなど)</div></div></div>
        {!d.many.length ? <Empty icon="check" text="該当なし" /> : <div className="table-wrap" style={{ boxShadow: "none" }}><table><thead><tr><th>ユーザー</th><th style={{ textAlign: "right" }}>IP数</th></tr></thead><tbody>{d.many.map((r) => <tr key={r.username} className="click" onClick={() => go("users", { q: r.username })}><td><b>{r.username}</b><div className="sub mono">{r.last_login_ip}</div></td><td style={{ textAlign: "right" }}>{r.count}</td></tr>)}</tbody></table></div>}</div>
    </div>
    <div className="card card-pad"><div className="card-head"><h2>国別アクセス</h2></div>
      {!d.countries.length ? <Empty icon="globe" text="データなし(Vercelの位置ヘッダーが付くとAxiomに記録されます)" /> : <div className="bars">{d.countries.map((r) => <div key={r.country || "-"} className="bar-row" style={{ gridTemplateColumns: "80px 1fr 60px" }}><b>{r.country || "不明"}</b><div className="bar"><i style={{ width: `${(r.n / d.countries[0].n) * 100}%` }} /></div><span className="sub" style={{ textAlign: "right" }}>{num(r.n)}</span></div>)}</div>}</div>
  </>;
}


/* =========================================================
   管理ログ(管理サイトのログイン履歴・操作履歴)
   ========================================================= */
function shortUA(ua = "") {
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return [br, os].filter(Boolean).join(" / ") || (ua ? ua.slice(0, 30) : "");
}
function opDetail(r) {
  const p = [];
  if (r.username) p.push(r.username);
  if (r.key) p.push(`${r.key}=${typeof r.value === "object" ? JSON.stringify(r.value) : r.value}`);
  if (r.patch) p.push(typeof r.patch === "object" ? JSON.stringify(r.patch) : r.patch);
  if (r.ip && String(r.type).startsWith("admin_ip")) p.push(r.ip);
  if (r.minutes != null) p.push(`${r.minutes}分`);
  if (r.accounts) p.push(`アカウント: ${[].concat(r.accounts).join(", ")}`);
  if (r.post_id) p.push(`投稿ID ${r.post_id}`);
  if (r.reason) p.push(r.reason);
  return p.join("  ");
}

export function Audit() {
  const allows = useAllowed();
  const { toast, confirm } = useUI();
  const [tab, setTab] = useState("login"); const [hours, setHours] = useState(168);
  const kind = tab === "login" ? "adminlogin" : "adminops";
  const { data, loading, error, reload } = useLoad(() => api(`/api/admin/axiom?kind=${kind}&hours=${hours}`), [kind, hours]);
  const { data: me } = useLoad(() => allows("whoami") ? api("/api/admin/whoami") : Promise.resolve(null), [allows("whoami")]);
  const rows = data?.rows || [];
  const day = Date.now() - 86400000;
  const fails = rows.filter((r) => r.type === "admin_login_failed" && new Date(r._time).getTime() > day).length;
  const lockedNow = rows.filter((r) => r.type === "admin_login_locked" && new Date(r._time).getTime() > day).length;
  const lastOk = rows.find((r) => r.type === "admin_login_success");
  const ban = async (ip) => {
    if (!(await confirm({ title: `${ip} をBANしますか?`, danger: true, okText: "24時間BAN", body: "このIPからのGather本体・管理サイトへのアクセスを24時間止めます。" }))) return;
    try { await api("/api/admin/ip-bans", "POST", { ip, minutes: 1440, reason: "管理サイトへの不正ログイン試行" }); toast("IPをBANしました"); } catch (e) { toast(e.message, "err"); }
  };
  return <>
    <div className="row">
      <Seg value={tab} onChange={setTab} options={[["login", "ログイン履歴"], ["ops", "操作履歴"]]} />
      <select className="select" style={{ width: 150 }} value={hours} onChange={(e) => setHours(Number(e.target.value))}>{[[24, "直近24時間"], [168, "直近7日"], [720, "直近30日"]].map(([h, l]) => <option key={h} value={h}>{l}</option>)}</select>
      <button className="btn" onClick={reload}><Icon name="refresh" size={15} />更新</button>
      {me && <span className="sub" style={{ marginLeft: "auto" }}>現在のIP: <span className="mono">{me.ip}</span></span>}
    </div>
    <ErrorBox text={error} />
    {tab === "login" && data && <div className="grid g3">
      <div className="card stat"><div className="label">直近24時間のログイン失敗</div><div className="num" style={{ color: fails ? "var(--red)" : undefined }}>{fails}</div>{fails >= 5 && <div className="sub" style={{ color: "var(--red)" }}>失敗が多発しています。IPを確認してください</div>}</div>
      <div className="card stat"><div className="label">直近24時間のロック</div><div className="num">{lockedNow}</div></div>
      <div className="card stat"><div className="label">最後のログイン成功</div><div style={{ fontWeight: 700 }}>{lastOk ? ago(lastOk._time) : "-"}</div><div className="sub mono">{lastOk?.ip || ""}</div></div>
    </div>}
    {loading && !data ? <Skeleton rows={6} /> : !rows.length ? <div className="card"><Empty icon="lock" text="該当するログがありません" /></div> : (
      <div className="table-wrap"><table>
        <thead><tr><th>時刻</th><th>種別</th><th>IP</th>{tab === "login" ? <><th className="hide-sm">場所</th><th className="hide-sm">端末</th></> : <th>内容</th>}<th /></tr></thead>
        <tbody>{rows.map((r, i) => { const [label, tone] = typeInfo(r.type); const mine = me && r.ip === me.ip; const bad = r.type === "admin_login_failed" || r.type === "admin_login_locked"; return (
          <tr key={i}>
            <td style={{ whiteSpace: "nowrap" }} title={fmtFull(r._time)}>{fmt(r._time)}</td>
            <td><Badge tone={tone}>{label}</Badge></td>
            <td className="mono">{r.ip || ""}{mine && <> <Badge tone="blue">あなた</Badge></>}</td>
            {tab === "login" ? <>
              <td className="hide-sm">{[r.country, r.region, r.city].filter(Boolean).join(" / ")}</td>
              <td className="hide-sm sub">{shortUA(r.ua || r.user_agent)}</td>
            </> : <td className="sub mono" style={{ maxWidth: 360 }}>{opDetail(r)}</td>}
            <td style={{ textAlign: "right" }}>{tab === "login" && bad && r.ip && !mine && <button className="btn sm soft-danger" disabled={!allows("POST ip-bans")} onClick={() => ban(r.ip)}>IP BAN</button>}</td>
          </tr>); })}</tbody>
      </table></div>
    )}
    <div className="sub">{tab === "login" ? "管理サイトのログインは5回失敗すると15分間ロックされ、その履歴もここに残ります。" : "管理サイトで行ったユーザー変更・設定変更・BAN・投稿などの記録です。"}(最大300件)</div>
  </>;
}
