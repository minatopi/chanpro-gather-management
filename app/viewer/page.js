import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { hogql } from "@/lib/posthog";
import { readSettings } from "@/lib/settings";
import { configuredStatus } from "@/lib/status";
import { viewerCan } from "@/lib/viewer-permissions";

export const dynamic = "force-dynamic";

async function countDevices(username) {
  const client = db();
  const { data, error } = await client.from("users").select("id").eq("username", username).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const result = await client.from("user_devices")
    .select("user_id", { count: "exact", head: true }).eq("user_id", data.id);
  if (result.error) throw result.error;
  return result.count;
}

function accessDistribution() {
  return hogql(`
    SELECT properties.$geoip_country_code AS country,
           properties.$geoip_subdivision_1_name AS region, count() AS views
    FROM events
    WHERE timestamp > now() - INTERVAL 30 DAY AND event = '$pageview'
      AND isNotNull(properties.$geoip_country_code)
    GROUP BY country, region HAVING count() >= 5
    ORDER BY views DESC LIMIT 100
  `);
}

export default async function Viewer({ searchParams }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "admin") redirect("/admin");
  const { username } = await searchParams;
  const name = typeof username === "string" ? username.trim().slice(0, 100) : "";
  const settings = await readSettings().catch(() => null);
  const showDevices = settings && viewerCan(settings, "management_view_devices");
  const showAccess = settings && viewerCan(settings, "management_view_access");
  const showStatus = settings && viewerCan(settings, "management_view_status");
  const [devices, distribution] = await Promise.allSettled([
    showDevices && name ? countDevices(name) : null,
    showAccess ? accessDistribution() : [],
  ]);

  return (
    <main className="stack" style={{ maxWidth: 960, margin: "32px auto", padding: "0 16px" }}>
      <header className="logo">
        <div className="logo-mark">C</div>
        <h1 style={{ fontSize: 18, margin: 0 }}>Chanpro Gather 管理 · 閲覧専用</h1>
        <form action="/api/admin/logout" method="post" style={{ marginLeft: "auto" }}>
          <button className="btn">ログアウト</button>
        </form>
      </header>
      {!settings && <p role="alert">閲覧範囲を取得できませんでした</p>}
      {settings && !showDevices && !showAccess && !showStatus && <p>閲覧が許可された項目はありません</p>}
      {showDevices && <section className="card card-pad">
        <h2>ユーザーの登録端末数</h2>
        <form className="stack" action="/viewer">
          <label>ユーザー名（完全一致）<input className="input" name="username" defaultValue={name} maxLength={100} required /></label>
          <button className="btn primary">検索</button>
        </form>
        {name && <p>{devices.status === "rejected" ? "端末数を取得できませんでした" : devices.value === null ? "ユーザーが見つかりません" : `登録端末数 ${devices.value} 台`}</p>}
      </section>}
      {showAccess && <section className="card card-pad">
        <h2>アクセス分布</h2>
        <p>過去30日のページ閲覧数。5件以上の国・地域を最大100件表示します。</p>
        {distribution.status === "rejected" ? <p role="alert">アクセス分布を取得できませんでした</p>
          : distribution.value.length === 0 ? <p>表示対象のデータはありません</p>
            : <div style={{ overflowX: "auto" }}>
              <table>
                <thead><tr><th scope="col">国コード</th><th scope="col">地域</th><th scope="col">閲覧数</th></tr></thead>
                <tbody>{distribution.value.map(({ country, region, views }) => (
                  <tr key={JSON.stringify([country, region])}><td>{country}</td><td>{region || "不明"}</td><td>{Number(views).toLocaleString("ja-JP")}</td></tr>
                ))}</tbody>
              </table>
            </div>}
      </section>}
      {showStatus && <section className="card card-pad">
        <h2>サービスの稼働設定</h2>
        <dl>{configuredStatus(settings).map(({ key, feature, status }) => (
          <div className="row" key={key}><dt>{feature}</dt><dd>{status}</dd></div>
        ))}</dl>
      </section>}
    </main>
  );
}
