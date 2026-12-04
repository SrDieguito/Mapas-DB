// Terreno de bloques generado por código (sin imágenes). Cada seed da un paisaje distinto.
export function Terrain({ seed, cols = 20, rows = 10 }: { seed: number; cols?: number; rows?: number }) {
  let s = seed * 7919 + 13
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
  let h = Math.ceil(rows / 2)
  const r: JSX.Element[] = []
  for (let x = 0; x < cols; x++) {
    h = Math.max(2, Math.min(rows - 1, h + Math.round((rnd() - 0.5) * 3)))
    for (let y = 0; y < h; y++)
      r.push(<rect key={`${x}-${y}`} x={x} y={rows - 1 - y} width="0.9" height="0.9" fill={y === h - 1 ? '#fff' : y > h - 3 ? '#8a8a8a' : '#3d3d3d'} />)
  }
  return <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="xMidYMax slice" shapeRendering="crispEdges" style={{ display: 'block', width: '100%', height: 'auto' }}>{r}</svg>
}
