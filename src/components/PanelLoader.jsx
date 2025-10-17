// src/components/PanelLoader.jsx
import Spinner from "./Spinner";

/**
 * Centered panel spinner (no text by default).
 * Use <PanelLoader size={20} /> to change size if needed.
 */
export default function PanelLoader({ size = 28, className = "" }) {
  return (
    <div className={`p-10 h-56 flex items-center justify-center ${className}`}>
      <Spinner size={size} />
    </div>
  );
}
