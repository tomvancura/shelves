// Only the day, for what is counted in weeks.
export const day = (at: string) => {
  const date = new Date(at);
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};
// A moment in the reader's own way of writing it. The year is only there if it isn't this one.
export const when = (at: string) => {
  const date = new Date(at);
  return date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};
