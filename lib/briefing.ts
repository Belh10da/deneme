// "Sabah brifingi": a few plain sentences about the day, built from data the dashboard already has.
// Rule-based on purpose: predictable, instant, no AI service needed.

export type BriefingInput = {
  nowTime: string; // "HH:MM" in the hub's time zone
  holiday: string | null; // e.g. "Cumhuriyet Bayramı" when Bilkent has no classes today
  classes: { code: string; start: string; end: string; room: string | null }[]; // today's, any order
  nextDeadline: { title: string; kind: string; inDays: number } | null; // nearest exam/deadline within a week
  todos: { open: number; high: number };
  weather: { code: number; max: number } | null; // today's forecast
  budget: { remaining: number; daysLeft: number } | null; // this month, in TRY
  subscriptions: { title: string; inDays: number }[]; // billed today/tomorrow
  lunch: string[] | null; // cafeteria fixed lunch, main dishes
  parisInDays: number | null;
  money: (n: number) => string;
};

const hm = (t: string) => t.slice(0, 5);

// Locative suffix follows how the time is read aloud: 10:30 "on otuz"→'da, 13:00 "on üç"→'te, 09:20 →'de.
const ONES = ["", "de", "de", "te", "te", "te", "da", "de", "de", "da"]; // bir iki üç dört beş altı yedi sekiz dokuz
const TENS = ["", "da", "de", "da", "ta", "de"]; // on yirmi otuz kırk elli
function lastWordSuffix(n: number) {
  if (n === 0) return "da"; // sıfır
  return n % 10 ? ONES[n % 10]! : TENS[Math.floor(n / 10)]!;
}
/** "10:30" → "10:30'da" */
export function atTime(t: string) {
  const [h = 0, m = 0] = hm(t).split(":").map(Number);
  return `${hm(t)}'${lastWordSuffix(m || h)}`;
}
const when = (d: number) => (d <= 0 ? "bugün" : d === 1 ? "yarın" : `${d} gün sonra`);
const isRain = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const isSnow = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;

export function buildBriefing(i: BriefingInput): string[] {
  const out: string[] = [];
  const now = hm(i.nowTime);
  const classes = [...i.classes].sort((a, b) => a.start.localeCompare(b.start));

  if (i.holiday) out.push(`Bugün ${i.holiday}, ders yok.`);
  else if (classes.length) {
    const current = classes.find((c) => hm(c.start) <= now && now < hm(c.end));
    const left = classes.filter((c) => hm(c.start) > now);
    const room = (c: { room: string | null }) => (c.room ? ` (${c.room})` : "");
    if (current)
      out.push(
        `Şu an ${current.code} dersindesin${room(current)}${left.length ? `; ardından ${left.length} ders daha var, sıradaki ${atTime(left[0]!.start)} ${left[0]!.code}` : ", bugünün son dersi"}.`,
      );
    else if (left.length === classes.length)
      out.push(
        classes.length === 1
          ? `Bugün tek dersin var: ${atTime(left[0]!.start)} ${left[0]!.code}${room(left[0]!)}.`
          : `Bugün ${classes.length} dersin var; ilki ${atTime(left[0]!.start)} ${left[0]!.code}${room(left[0]!)}.`,
      );
    else if (left.length)
      out.push(
        `Sıradaki ders ${atTime(left[0]!.start)} ${left[0]!.code}${room(left[0]!)}${left.length > 1 ? `, sonrasında ${left.length - 1} ders daha` : ""}.`,
      );
    else out.push("Bugünkü derslerin bitti.");
  }

  if (i.nextDeadline) {
    const what = i.nextDeadline.kind === "exam" ? "sınavı" : "teslimi";
    const title = i.nextDeadline.title;
    out.push(
      /sınav|exam|midterm|final|teslim|ödev|quiz/i.test(title)
        ? `${title} ${when(i.nextDeadline.inDays)}.`
        : `${title} ${what} ${when(i.nextDeadline.inDays)}.`,
    );
  }

  if (i.todos.open)
    out.push(
      `Bugün için ${i.todos.open} görevin var${i.todos.high ? `, ${i.todos.high} tanesi öncelikli` : ""}.`,
    );

  if (i.weather) {
    if (isSnow(i.weather.code)) out.push("Kar bekleniyor, sıkı giyin.");
    else if (isRain(i.weather.code)) out.push("Yağmur bekleniyor, şemsiyeni al.");
    else if (i.weather.max >= 30) out.push(`Hava sıcak, ${i.weather.max}° bekleniyor.`);
    else if (i.weather.max <= 3) out.push(`Hava soğuk, en fazla ${i.weather.max}°.`);
  }

  if (i.budget) {
    if (i.budget.remaining < 0) out.push(`Bu ay bütçeyi ${i.money(-i.budget.remaining)} aştın.`);
    else
      out.push(
        `Bu ay bütçende ${i.money(i.budget.remaining)} kaldı; ay sonuna kadar günde yaklaşık ${i.money(Math.floor(i.budget.remaining / Math.max(1, i.budget.daysLeft)))} harcayabilirsin.`,
      );
  }
  for (const s of i.subscriptions.filter((s) => s.inDays <= 1).slice(0, 2))
    out.push(`${s.title} ${when(s.inDays)} çekilecek.`);

  if (i.lunch?.length && !i.holiday && now < "14:00")
    out.push(`Yemekhanede öğlen ${i.lunch.slice(0, 2).join(" ve ")} var.`);
  if (i.parisInDays !== null && i.parisInDays >= 0 && i.parisInDays <= 60)
    out.push(
      i.parisInDays === 0
        ? "Bugün Paris'e gidiyorsun, bon voyage!"
        : `Paris'e ${i.parisInDays} gün kaldı.`,
    );

  return out;
}

/** Days left in the month including today. */
export function daysLeftInMonth(today: string) {
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
}
