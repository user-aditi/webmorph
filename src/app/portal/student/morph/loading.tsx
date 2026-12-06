export default function Loading() {
  return <div className="morph" aria-busy="true" aria-label="Composing your workspace">
    <header className="morph-hero">
      <div className="skeleton" style={{ height: 14, width: 220 }}/>
      <div className="skeleton" style={{ height: 46, width: "min(560px, 90%)" }}/>
      <div className="skeleton" style={{ height: 16, width: "min(680px, 95%)" }}/>
    </header>
    <div className="morph-body">
      <div style={{ display: "grid", gap: 14 }}>{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 34 }}/>)}</div>
      <div className="morph-flow">
        <div className="brief"><div className="skeleton" style={{ height: 16, width: "70%" }}/><div className="skeleton" style={{ height: 16, width: "85%" }}/><div className="skeleton" style={{ height: 16, width: "60%" }}/></div>
        <div className="step step-hero"><div className="skeleton" style={{ height: 26, width: "40%" }}/><div className="skeleton" style={{ height: 120 }}/></div>
      </div>
    </div>
  </div>;
}
