"use client";
import { createContext, useContext, useState } from "react";
import { GROUPS, PERMISSION_KEYS } from "@/lib/management-permissions";
import { api, ErrorBox, Skeleton, useLoad, useUI } from "./ui";

export const PermissionContext = createContext(PERMISSION_KEYS);
export function useAllowed() {
  const permissions = useContext(PermissionContext);
  return (key) => permissions.includes(key);
}

export function PermissionEditor({ user }) {
  const allows = useAllowed();
  const { toast } = useUI();
  const { data, error, loading } = useLoad(() =>
    api("/api/admin/management-permissions?id=" + encodeURIComponent(user.id)), [user.id]);
  const [draft, setDraft] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const editable = allows("PUT management-permissions");
  const allEditable = PERMISSION_KEYS.every(allows);
  const selected = draft || saved || data?.permissions || [];
  const save = async () => {
    setBusy(true);
    try {
      const result = await api("/api/admin/management-permissions", "PUT", { id: user.id, permissions: selected });
      setSaved(result.permissions);
      setDraft(null);
      toast("管理サイト権限を保存しました");
    } catch (e) {
      toast(e.message, "err");
    } finally {
      setBusy(false);
    }
  };
  if (loading) return <Skeleton rows={2} />;
  if (error) return <ErrorBox text={error} />;
  return <details className="card card-pad stack">
    <summary>管理サイト権限</summary>
    {data?.permissions === null && saved === null && <p className="sub">個別設定なし。保存すると、このユーザーの既定の閲覧範囲が下の設定に切り替わります。</p>}
    {editable && !allEditable && <p className="sub">自分が保持している権限を変更できます。</p>}
    <fieldset disabled={!editable || busy} style={{ border: 0, padding: 0, margin: 0 }}>
      {editable && <div className="row">
        <button type="button" className="btn sm" onClick={() => setDraft(PERMISSION_KEYS.filter((key) => allows(key) || selected.includes(key)))}>{allEditable ? "すべて許可" : "変更可能な権限をすべて許可"}</button>
        <button type="button" className="btn sm" onClick={() => setDraft(selected.filter((key) => !allows(key)))}>{allEditable ? "すべて解除" : "変更可能な権限をすべて解除"}</button>
      </div>}
      {Object.entries(GROUPS).map(([group, [label, entries]]) => <details key={group}>
        <summary>{label}（{Object.keys(entries).filter((key) => selected.includes(key)).length}/{Object.keys(entries).length}）</summary>
        {Object.entries(entries).map(([key, title]) => <label key={key} className="feat">
          <span>{title}</span>
          <input type="checkbox" disabled={!allows(key)} checked={selected.includes(key)} onChange={(event) =>
            setDraft(event.target.checked ? [...selected, key] : selected.filter((item) => item !== key))} />
        </label>)}
      </details>)}
      {editable && <button type="button" className="btn primary" disabled={draft === null} onClick={save}>権限を保存</button>}
    </fieldset>
  </details>;
}
