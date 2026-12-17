import "../stil/raster.css";

export function Skelett() {
  return <div className="raster raster-skelett" role="group" aria-busy="true" aria-label="Karten laden">
    {Array.from({ length: 6 }, (_, i) => <span key={i} />)}
  </div>;
}
