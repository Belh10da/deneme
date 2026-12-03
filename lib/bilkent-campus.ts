// Parsers for two more public Bilkent pages: the cafeteria menu (bais.bilkent.edu.tr/menu, served at
// kafemud.bilkent.edu.tr/monu_tr.html) and the academic calendar (w3.bilkent.edu.tr/bilkent/academic-calendar/).
import { decodeEntities } from "@/lib/bilkent";

const text = (html: string) =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

// ---------- Cafeteria ----------
export type MealItem = { name: string; vegan: boolean };
export type Meal = {
  kind: "lunch" | "dinner" | "choice" | "other";
  title: string;
  time: string | null;
  items: MealItem[];
  kcal: number | null;
};
export type DayMenu = { date: string; meals: Meal[] };

function mealKind(title: string): Meal["kind"] {
  const t = title.toLocaleLowerCase("tr-TR");
  if (t.includes("seçmeli")) return "choice";
  if (t.includes("öğle")) return "lunch";
  if (t.includes("akşam")) return "dinner";
  return "other";
}
export const MEAL_LABEL: Record<Meal["kind"], string> = {
  lunch: "Öğle · fiks menü",
  dinner: "Akşam · fiks menü",
  choice: "Seçmeli menü",
  other: "Menü",
};

export function parseCafeteriaMenu(html: string): DayMenu[] {
  const marks = [...html.matchAll(/id="day-(\d{4}-\d{2}-\d{2})-tab-pane"/g)];
  return marks.map((m, i) => {
    const section = html.slice(m.index!, marks[i + 1]?.index ?? html.length);
    const cards = section.split(/<h5\b/).slice(1);
    const meals = cards
      .map((card): Meal => {
        const title = text(card.slice(card.indexOf(">") + 1, card.indexOf("</h5>")));
        const time =
          card.match(/bi-clock[^>]*><\/i>\s*([\d:]+\s*-\s*[\d:]+)/)?.[1]?.replace(/\s+/g, " ") ??
          null;
        const items = [
          ...card.matchAll(
            /class="(meal-item(?:-vegan)?)\b[^"]*"[\s\S]*?<div class="fw-bold[^"]*">([\s\S]*?)<\/div>/g,
          ),
        ]
          .map((x) => ({
            name: text(x[2]!.replace(/<span class="badge[^"]*">[\s\S]*?<\/span>/g, "")),
            vegan: x[1] === "meal-item-vegan" || /badge[^>]*>\s*Vegan/i.test(x[2]!),
          }))
          .filter((x) => x.name);
        const kcal = Number(
          card.match(/Enerji \(k\.cal\.\)[\s\S]*?<strong[^>]*>\s*(\d+)/)?.[1] ?? NaN,
        );
        return {
          kind: mealKind(title),
          title,
          time,
          items,
          kcal: Number.isFinite(kcal) ? kcal : null,
        };
      })
      .filter((meal) => meal.title && meal.items.length);
    return { date: m[1]!, meals };
  });
}

// ---------- Academic calendar ----------
export type CalendarEntry = {
  start: string;
  end: string | null;
  time: string | null;
  title: string;
  titleTr: string;
  holiday: boolean;
  term: string;
  kind: "holiday" | "exam" | "deadline" | "term";
  important: boolean;
};

const MONTHS: Record<string, string> = {
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
};
const DATE =
  /(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})(?:, [A-Za-z]+)?(?: \((\d{2}:\d{2})\))?/g;
const toIso = (d: string, m: string, y: string) =>
  `${y}-${MONTHS[m.toLowerCase()]}-${d.padStart(2, "0")}`;

/** Turkish names for the dates a student cares about; anything else keeps Bilkent's English wording. */
const TR: [RegExp, string][] = [
  [/^classes begin$/i, "Dersler başlıyor"],
  [/^last day of classes$/i, "Derslerin son günü"],
  [/^final exams$/i, "Final sınavları"],
  [/^course registrations$/i, "Ders kayıtları"],
  [/^course drop deadline$/i, "Ders bırakma son günü"],
  [/^course add deadline$/i, "Ders ekleme son günü"],
  [/^withdraw dates$/i, "Dersten çekilme (W) dönemi"],
  [/^course pre-registrations?$/i, "Ders ön kaydı"],
  [/^exam reservations begin$/i, "Sınav rezervasyonları başlıyor"],
  [/^final exams list finalized$/i, "Final sınav listesi kesinleşiyor"],
  [/^tuition due for all continuing students$/i, "Öğrenim ücreti son ödeme günü"],
  [/^republic day holiday$/i, "Cumhuriyet Bayramı"],
  [/^victory day holiday$/i, "Zafer Bayramı"],
  [/^national holiday$/i, "Ulusal bayram"],
  [/^new year.s day holiday$/i, "Yılbaşı tatili"],
  [/^half day holiday\s*-\s*no classes$/i, "Yarım gün tatil, ders yok"],
  [/^half day holiday$/i, "Arife: yarım gün tatil"],
  [/^course registrations for summer school$/i, "Yaz okulu ders kayıtları"],
  [/^no classes$/i, "Ders yok"],
  [/^no final exams$/i, "Final sınavı yok"],
  [/^commemoration of atatürk$/i, "Atatürk'ü anma günü"],
  [/ramadan|eid al-fitr/i, "Ramazan Bayramı"],
  [/sacrifice|eid al-adha/i, "Kurban Bayramı"],
  [/labou?r (and solidarity )?day/i, "Emek ve Dayanışma Günü"],
  [/national sovereignty/i, "Ulusal Egemenlik ve Çocuk Bayramı"],
  [/commemoration of atatürk, youth and sports/i, "Gençlik ve Spor Bayramı"],
  [/democracy and national unity/i, "Demokrasi ve Milli Birlik Günü"],
  [/^midterm/i, "Ara sınav dönemi"],
  [/^spring break|semester break/i, "Dönem arası tatil"],
];
const IMPORTANT =
  /classes begin|last day of classes|^final exams$|course registrations|course (drop|add) deadline|withdraw|course pre-registration|tuition due for all|midterm|break|holiday|feast|^no classes$|commemoration/i;
const NOT_FOR_UNDERGRADS =
  /english preparatory|pae exam|graduate|aptitude|transfer|new students?|international|exchange students|minor program|second major|leave-of-absence|registrar|fz grades|scholarship|ge100/i;

export function parseAcademicCalendar(html: string): CalendarEntry[] {
  const out: CalendarEntry[] = [];
  for (const table of html.matchAll(/<table id="tablepress-\d+"[\s\S]*?<\/table>/g)) {
    const head = text(table[0].match(/<th[^>]*>([\s\S]*?)<\/th>/)?.[1] ?? "");
    const term = /fall/i.test(head)
      ? "Güz"
      : /spring/i.test(head)
        ? "Bahar"
        : /summer/i.test(head)
          ? "Yaz"
          : "Hazırlık";
    for (const row of table[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cells = [...row[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)];
      if (cells.length < 2) continue;
      const dates = [...text(cells[0]![1]!).matchAll(DATE)];
      const title = text(cells[1]![1]!);
      if (!dates.length || !title) continue;
      const [d1, d2] = dates;
      const holiday = /class=["']?tatil/.test(row[1]!);
      const start = toIso(d1![1]!, d1![2]!, d1![3]!);
      const titleTr =
        /^national holiday$/i.test(title) && start.endsWith("-07-15")
          ? "Demokrasi ve Milli Birlik Günü"
          : (TR.find(([re]) => re.test(title))?.[1] ?? title);
      const kind: CalendarEntry["kind"] =
        holiday || /holiday|no classes|feast|break/i.test(title)
          ? "holiday"
          : /exam/i.test(title)
            ? "exam"
            : /deadline|due|withdraw|registration/i.test(title)
              ? "deadline"
              : "term";
      out.push({
        start,
        end: d2 ? toIso(d2[1]!, d2[2]!, d2[3]!) : null,
        time: d1![4] ?? null,
        title,
        titleTr,
        holiday,
        term,
        kind,
        // Summer school dates and "no final exams" days are listed but not pre-selected.
        important:
          (holiday || IMPORTANT.test(title)) &&
          !NOT_FOR_UNDERGRADS.test(title) &&
          !/^no final exams$/i.test(title) &&
          !(term === "Yaz" && !holiday),
      });
    }
  }
  return out;
}

/** Title used when the entry is saved to the user's calendar (ranges show their end date). */
export function calendarEventTitle(e: CalendarEntry) {
  const prefix = e.term === "Yaz" && !e.holiday ? "Bilkent yaz okulu" : "Bilkent";
  if (!e.end) return `${prefix}: ${e.titleTr}`;
  const end = new Date(`${e.end}T12:00:00Z`).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${prefix}: ${e.titleTr} (→ ${end})`;
}
