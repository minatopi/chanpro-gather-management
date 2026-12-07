"use client";
import { useState } from "react";

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const credentials = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.ok) location.replace(result.destination);
      else setError(result?.error || `ログインに失敗しました（HTTP ${response.status}）`);
    } catch {
      setError("認証サービスに接続できません");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form method="post" onSubmit={submit} className="card login-card">
        <div className="logo">
          <div className="logo-mark">C</div>
          <h1 style={{ fontSize: 20, margin: 0 }}>Chanpro Gather 管理</h1>
        </div>
        <div className="stack" style={{ textAlign: "left" }}>
          <label>ユーザー名<input className="input" name="username" autoComplete="username" maxLength={100} required autoFocus /></label>
          <label>ユーザーのパスワード<input className="input" name="password" type="password" autoComplete="current-password" maxLength={1024} required /></label>
          <label>管理サイト用の固定パスワード<input className="input" name="fixedPassword" type="password" autoComplete="new-password" maxLength={1024} required /></label>
          {error && <div role="alert" className="notice err">{error}</div>}
          <button className="btn primary" disabled={busy}>{busy ? "確認中…" : "ログイン"}</button>
        </div>
      </form>
    </div>
  );
}
