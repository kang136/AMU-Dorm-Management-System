import { useEffect, useMemo, useState } from "react";
import { BedDouble } from "lucide-react";
import { apiRequest } from "../lib/api";

const floorLabel = (floor) => ["Ground floor", "First floor", "Second floor", "Third floor"][Number(floor)] || `Floor ${floor}`;

export default function BedAvailability({ sex = "all", value = "", onChange, refreshKey = 0 }) {
  const [beds, setBeds] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selection, setSelection] = useState({});
  useEffect(() => {
    let active = true;
    apiRequest(`/dashboard/bed-map?sex=${encodeURIComponent(sex)}`)
      .then((result) => { if (active) { setBeds(result.beds); setError(""); } })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [sex, refreshKey]);
  const blocks = useMemo(() => [...new Map(beds.map((bed) => [bed.block, bed.blockName])).entries()], [beds]);
  const block = blocks.some(([code]) => code === selection.block) ? selection.block : blocks[0]?.[0];
  const blockBeds = beds.filter((bed) => bed.block === block);
  const floors = [...new Set(blockBeds.map((bed) => String(bed.floor)))].sort((a, b) => Number(a) - Number(b));
  const floor = floors.includes(selection.floor) ? selection.floor : floors[0];
  const floorBeds = blockBeds.filter((bed) => String(bed.floor) === floor);
  const rooms = [...new Set(floorBeds.map((bed) => bed.room))];
  const room = rooms.includes(selection.room) ? selection.room : rooms[0];
  const roomBeds = floorBeds.filter((bed) => bed.room === room);
  const free = roomBeds.filter((bed) => bed.status === "available").length;
  function selectLocation(next) {
    setSelection(next);
    onChange?.("");
  }
  return <fieldset className="bed-availability">
    <legend>Bed availability</legend>
    {loading ? <p role="status">Loading bed availability…</p> : error ? <p className="action-notice action-error" role="alert">{error}</p> : !beds.length ? <p className="empty-state">No matching dormitories were found.</p> : <>
      <div className="bed-location-fields">
        <label className="form-field"><span>Block</span><select value={block} onChange={(event) => selectLocation({ block: event.target.value })}>{blocks.map(([code, name]) => <option key={code} value={code}>{name} ({code})</option>)}</select></label>
        <label className="form-field"><span>Floor</span><select value={floor} onChange={(event) => selectLocation({ block, floor: event.target.value })}>{floors.map((item) => <option key={item} value={item}>{floorLabel(item)}</option>)}</select></label>
        <label className="form-field"><span>Dormitory</span><select value={room} onChange={(event) => selectLocation({ block, floor, room: event.target.value })}>{rooms.map((item) => <option key={item} value={item}>{block}-{item}</option>)}</select></label>
      </div>
      <p className="bed-count">{free} of {roomBeds.length} beds available in {block}-{room}</p>
      <div className="bed-grid">{roomBeds.map((bed) => <button key={bed.id} type="button" className={`bed-tile ${bed.status} ${value === bed.id ? "chosen" : ""}`} disabled={!onChange || bed.status !== "available"} aria-pressed={onChange ? value === bed.id : undefined} onClick={() => onChange?.(bed.id)}>
        <BedDouble size={22} /><strong>{bed.label}</strong><span>{bed.status === "available" ? "Available" : bed.status === "occupied" ? "Occupied" : "Unavailable"}</span>
      </button>)}</div>
    </>}
  </fieldset>;
}
