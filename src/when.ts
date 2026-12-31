// A moment in the reader's own way of writing it. The year is only there if it isn't this one.
export const when = (at: string) => {
  const date = new Date(at);
  return date.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }) });
};
