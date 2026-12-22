// The coming JLPT dates, worked out on their own for the checks (not with the app's code): the first Sunday of July and
// of December, from two weeks after the given day on (least: from that many days after it).
// exams('2026-12-22') -> ['2027-07-04', '2027-12-05', '2028-07-02']
const DAY = 864e5;
function exams(day, n = 3, least = 14) {
  const out = [];
  for (let t = Date.parse(day + 'T00:00:00Z') + least * DAY; out.length < n; t += DAY) {
    const d = new Date(t);
    if (d.getUTCDay() === 0 && d.getUTCDate() <= 7 && (d.getUTCMonth() === 6 || d.getUTCMonth() === 11)) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
// the date the main app starts a new goal from: the first of them that two sessions a day or fewer get the course done
// for, the last week kept for mock exams
const firstFor = (day, sessions) => exams(day).find((x) => 2 * ((Date.parse(x) - Date.parse(day)) / DAY - 7) >= sessions) || exams(day)[2];
// today on this machine, as the app reads it
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
module.exports = { exams, firstFor, today };
