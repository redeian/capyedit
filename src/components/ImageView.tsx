import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { AnimatedPresence } from "./AnimatedPresence";

export const IMAGE_SIZE_OPTIONS = [
  { label: "S", value: "small", width: "200px", title: "Small (200px)" },
  { label: "M", value: "mid", width: "400px", title: "Medium (400px)" },
  { label: "L", value: "large", width: "800px", title: "Large (800px)" },
  { label: "Full", value: "full", width: "100%", title: "Full width" },
] as const;

export type ImageSizeValue = (typeof IMAGE_SIZE_OPTIONS)[number]["value"] | null;

export function ImageView({ node, updateAttributes, selected }: NodeViewProps) {
  const { src, alt, title, dataSize } = node.attrs as {
    src: string;
    alt: string;
    title: string;
    dataSize: string | null;
  };
  const [hovered, setHovered] = useState(false);

  const currentSize = IMAGE_SIZE_OPTIONS.find((o) => o.value === dataSize);
  const width = currentSize?.width;

  return (
    <NodeViewWrapper
      className="image-node-view"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <img
        src={src}
        alt={alt || ""}
        title={title || undefined}
        style={width ? { width } : undefined}
        data-size={dataSize || undefined}
        className="border border-border rounded-[12px]"
        draggable={false}
      />
      <AnimatedPresence open={hovered || selected} origin="top right">
        <div className="image-size-selector glass-pop-faint rounded-full" contentEditable={false}>
          {IMAGE_SIZE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              className={`image-size-btn ${dataSize === opt.value ? "active" : ""}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                updateAttributes({ dataSize: opt.value });
              }}
              title={opt.title}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </AnimatedPresence>
    </NodeViewWrapper>
  );
}