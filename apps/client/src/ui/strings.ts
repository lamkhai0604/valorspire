import type { BuildingId } from "../world/base-map.ts";

/** Player-facing text. Vietnamese first; other languages can be added as further tables. */
export const STRINGS = {
  title: "Valorspire",
  place: "Căn cứ",
  prototype: "Bản dựng thử",
  hint: "Chạm vào đường để di chuyển, chạm vào tòa nhà để xem.",
  party: "Đội hình",
  walking: "Đang đi",
  resting: "Đang nghỉ",
  close: "Đóng",
  loading: "Đang mở cổng căn cứ…",
  artMissing: "Chưa có hình ảnh của game",
  artMissingHelp: "Chạy lệnh npm run art:sync -- <đường dẫn tới ai-workspace>, rồi tải lại trang.",
  startFailed: "Không mở được căn cứ",
  startFailedHelp: "Trình duyệt cần bật WebGL. Hãy thử tải lại trang hoặc dùng trình duyệt khác.",
  previewBlockedHelp: "Hãy tải file về máy rồi mở bằng Chrome.",
  notOpen: "Chức năng này chưa có trong bản dựng thử.",
} as const;

export interface BuildingText {
  name: string;
  summary: string;
}

/** What each building is for, from the GDD v0.3 and owner decisions D2 and D3. */
export const BUILDING_TEXT: Record<BuildingId, BuildingText> = {
  tower_gate: { name: "Cổng tháp", summary: "Lối vào Tháp Trăm Tầng. Bản đầu tiên mở từ tầng 1 đến tầng 5." },
  great_hall: { name: "Đại sảnh", summary: "Xem tiến độ leo tháp và chuẩn bị đội trước khi ra trận." },
  inn: { name: "Quán trọ", summary: "Nơi chiêu mộ hero mới. Mở sau khi vượt tầng 5." },
  training_hall: { name: "Phòng tập", summary: "Dùng tài nguyên từ hầm ngục để nâng cấp hero." },
  infirmary: { name: "Bệnh xá", summary: "Hero gục trong trận nghỉ ở đây đến khi hồi phục. Cấp hero càng cao thì nghỉ càng lâu." },
};
