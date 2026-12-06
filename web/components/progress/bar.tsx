/** Chỉ minh họa: con số luôn có bằng chữ bên cạnh. Không dùng khi chưa có dữ liệu. */
export function Bar({ share }: { share: number }) {
  return (
    <div aria-hidden data-testid="bar" className="h-2 overflow-hidden rounded-full border border-input bg-muted">
      <div className="h-full bg-primary" style={{ width: `${share * 100}%` }} />
    </div>
  );
}
