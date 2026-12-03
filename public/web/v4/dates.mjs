const validDay=d=>typeof d==="string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d>"1900-01-01" && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
export function eventRange(item) {
  if (validDay(item.eventStart || "") && validDay(item.eventEnd || "") && item.eventStart<=item.eventEnd) return [item.eventStart, item.eventEnd];
  const m = String(item.USAGE_DAY_WEEK_AND_TIME || "").match(/(\d{4}-\d{2}-\d{2})\s*[–~-]\s*(\d{4}-\d{2}-\d{2})/);
  if (m && validDay(m[1]) && validDay(m[2]) && m[1]<=m[2]) return [m[1], m[2]];
  if (validDay(item.op_st_dt) && validDay(item.op_ed_dt) && item.op_st_dt<=item.op_ed_dt) return [item.op_st_dt, item.op_ed_dt];
  return null;
}
