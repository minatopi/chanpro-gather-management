export const VIEWER_PERMISSIONS = {
  management_view_devices: { label: "ユーザーの登録端末数", defaultValue: true },
  management_view_access: { label: "国・地域別アクセス集計", defaultValue: true },
  management_view_status: { label: "サービスの稼働状況", defaultValue: false },
};

export function viewerCan(settings, key) {
  return typeof settings[key] === "boolean" ? settings[key] : VIEWER_PERMISSIONS[key].defaultValue;
}
