const paths = {
  close: "M6 6l12 12M6 18 18 6",
  back: "M20 12H4m7-7-7 7 7 7",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3",
  unlock: "M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0M12 14v3",
  send: "M5 11.5 12 4l7 7.5M12 5v15",
  timer: "M12 6a8 8 0 1 1-8 8 8 8 0 0 1 8-8M10 2h4m-2 0v3m0 5v4l3 2m3-8 2-2",
  settings: "M3 7h4m5 0h9M3 17h10m5 0h3M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Zm6 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Z",
  connection: "M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 4a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2",
  context: "M3 9V5a2 2 0 0 1 2-2h4m6 0h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m6 0h4a2 2 0 0 0 2-2v-4M8 9h8v6H8z",
  play: "M12 2c1 6 3 9 9 10-6 1-8 3-9 10-1-7-3-9-9-10 6-1 8-4 9-10ZM19 2v4m-2-2h4",
  heart: "M12 20 4 12C-1 5 7 1 12 7c5-6 13-2 8 5Z",
  pie: "M3 13Q4 6 12 6t9 7M2 13h20M4 15l2 4h12l2-4M9 10l2-2m2 2 2-2",
  check: "M4 12l5 5L20 6",
};

export function Icon({ name, size=17 }: { name: keyof typeof paths; size?: number }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
