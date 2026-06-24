/**
 * Shared shell for all IVF / fertility routes — offsets fixed EMR sidebar via page-wrapper.
 */
export default function IvfModuleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-wrapper fertility-module-page">
      <div className="content">{children}</div>
    </div>
  );
}
