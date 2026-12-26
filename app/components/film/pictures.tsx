import type { CSSProperties } from "react";

const at = (seconds: number, more: Record<string, string | number> = {}) => ({ "--at": `${seconds}s`, ...more }) as CSSProperties;

/** Two lines out of 1.0: one goes on to new versions, the other stays and gets fixes */
export function TracksPicture() {
  return (
    <svg viewBox="0 0 640 420" className="picture-tracks">
      <path pathLength={1} className="draw" style={at(0.2)} d="M70 210H190" />
      <path pathLength={1} className="draw line-blue" style={at(0.8)} d="M190 210C260 210 260 105 330 105H610" />
      <path pathLength={1} className="draw" style={at(0.8)} d="M190 210C260 210 260 315 330 315H610" />
      <g className="pop" style={at(0.7)}><circle cx="190" cy="210" r="30" className="fill-ink" /><text x="190" y="217" className="on-ink">1.0</text></g>
      {["1.1", "1.2", "1.3"].map((name, i) => (
        <g key={name} className="pop" style={at(1.7 + i * 0.35)}><circle cx={365 + i * 95} cy="105" r="25" className="fill-blue" /><text x={365 + i * 95} y="111" className="on-blue">{name}</text></g>
      ))}
      {[0, 1, 2, 3, 4].map((i) => <circle key={i} cx={350 + i * 56} cy="315" r="8" className="pop fill-ink" style={at(2 + i * 0.25)} />)}
      <text x="335" y="52" className="caption fade" style={at(1.6)}>Development</text>
      <text x="335" y="368" className="caption fade" style={at(1.9)}>Long-term support</text>
    </svg>
  );
}

/** A click starts the database; then a query explains itself */
export function EditorPicture() {
  return (
    <div className="picture-editor">
      <div className="editor-bar"><i /><i /><i /></div>
      <div className="editor-body">
        <div className="editor-side">
          <p>Connections</p>
          <div className="editor-button">DocumentDB Local</div>
          {["store", "orders", "customers", "products"].map((name, i) => <span key={name} className="fade" style={at(2 + i * 0.16, { paddingLeft: i ? "1.9em" : "0.9em" })}>{name}</span>)}
        </div>
        <div className="editor-main">
          <p>Query Insights</p>
          {[92, 64, 38, 22].map((wide, i) => <div key={wide} className="grow" style={at(2.8 + i * 0.18, { width: `${wide}%` })} />)}
          <div className="editor-lines">
            {[70, 48, 60, 34].map((wide, i) => <span key={wide} className="grow" style={at(3.7 + i * 0.12, { width: `${wide}%` })} />)}
          </div>
        </div>
      </div>
      <svg className="editor-cursor" viewBox="0 0 24 24"><path d="M5 2l14 11-6.500.800L16.500 21l-3 1.300-3.200-7.300L5 19.500z" fill="#fff" stroke="#111" strokeWidth="1.400" /></svg>
    </div>
  );
}

const drum = "M0 14C0 6 20 0 45 0s45 6 45 14v96c0 8-20 14-45 14S0 118 0 110Z";

/** Three lines of YAML, three instances */
export function OperatorPicture() {
  return (
    <div className="picture-operator">
      <pre>{["kind: DocumentDB", "metadata:", "  name: my-documentdb", "spec:", "  instancesPerNode: 3"].map((line, i) => <span key={line} className="type" style={at(0.2 + i * 0.4, { "--n": line.length })}>{line}</span>)}</pre>
      <svg viewBox="0 0 400 190">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${20 + i * 135} 34)`}>
            <g className="drop" style={at(2.4 + i * 0.3)}>
              <path d={drum} className={i ? "fill-drum" : "fill-blue"} />
              {[14, 46, 78].map((y) => <path key={y} d={`M0 ${y}c0 8 20 14 45 14s45-6 45-14`} className="line-drum" />)}
            </g>
          </g>
        ))}
        <path pathLength={1} className="draw line-blue" style={at(3.5)} d="M75 30C110 0 165 0 200 30" />
        <path pathLength={1} className="draw line-blue" style={at(3.7)} d="M75 30C140-18 270-18 335 30" />
      </svg>
    </div>
  );
}
