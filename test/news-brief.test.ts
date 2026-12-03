import { describe, expect, it } from "vitest";
import {
  buildBrief,
  classify,
  groupSameStory,
  sameListStory,
  shortSummary,
  type BriefInput,
} from "@/lib/news-brief";
import { blockTimes, currentSlot, gridRow, slotsOf } from "@/lib/schedule";
import { mapsLink, parseMapsUrl } from "@/lib/places";

// Headlines taken from real feeds (28 October 2026).
const en = (title: string, group: "world" | "tech" = "world") => ({
  title,
  summary: "",
  lang: "en" as const,
  group,
});
const tr = (title: string, summary = "") => ({
  title,
  summary,
  lang: "tr" as const,
  group: "turkey" as const,
});

describe("brief sections", () => {
  it("English headlines are not lower-cased with Turkish rules (AI, IPO)", () => {
    expect(
      classify(en("Jio shares surge 21% in market debut after blockbuster India IPO", "tech")),
    ).toBe("tech");
    expect(classify(en("Parents sue OpenAI, alleging GPT-4o coached their daughter", "tech"))).toBe(
      "tech",
    );
  });
  it("gadget launches only count when they involve the big companies", () => {
    expect(classify(en("Guidewire buys Hyperexponential for $1.7B in cash", "tech"))).toBe("tech");
    expect(classify(en("GM is embracing hybrids now", "tech"))).toBeNull();
  });
  it("elections, foreign policy and Turkish politics", () => {
    expect(classify(en("Israeli election: As votes are counted, no clear winner emerges"))).toBe(
      "world",
    );
    expect(classify(en("The Putin call dividing EU leaders"))).toBe("foreign");
    expect(classify(tr("CHP Grup Başkanvekili Kılıç’tan Cemil Tugay hakkında suç duyurusu"))).toBe(
      "turkey",
    );
    expect(
      classify(
        tr(
          "Emekli maaşlarına iyileştirme: Yaş ve hane geliri kriterleri tartışılıyor",
          "AKP kaynaklarının verdiği bilgiye göre…",
        ),
      ),
    ).toBe("turkey");
  });
  it("other countries' parliaments are not Turkish domestic politics", () => {
    expect(classify(tr("İsrail seçim sonuçları: Partiler meclis çoğunluğunu sağlayamıyor"))).toBe(
      "world",
    );
    expect(
      classify(
        tr(
          "Fransa Senatosu, gösterilerdeki zararın protestoculara ödetilmesini öngören tasarıyı kabul etti",
        ),
      ),
    ).not.toBe("turkey");
  });
  it("'için' is not China, and sport / podcasts are dropped", () => {
    expect(
      classify(tr("Ömür boyu cruise yolculuğu için yola çıkan 200 yolcu Kamboçya'da mahsur kaldı")),
    ).toBeNull();
    expect(
      classify(en("Mbappé's China faux pas: When the sports world collides with geopolitics")),
    ).toBeNull();
    expect(
      classify(tr("Toplum ve Siyaset (41): Trump kaybederse dünya daha mı tehlikeli olacak?")),
    ).toBeNull();
  });
});

describe("brief clustering and ranking", () => {
  const now = Date.parse("2026-10-28T12:00:00Z");
  const at = (h: number) => new Date(now - h * 3600_000).toUTCString();
  const item = (
    source: string,
    title: string,
    lang: "tr" | "en",
    h = 2,
    summary = "",
  ): BriefInput => ({
    source,
    title,
    link: `https://example.org/${encodeURIComponent(source + title)}`,
    date: at(h),
    lang,
    summary,
    group: lang === "tr" ? "turkey" : "world",
  });
  it("merges the same story across outlets and languages and ranks it first", () => {
    const b = buildBrief(
      [
        item(
          "France 24",
          "Israeli election: As votes are counted, no clear winner emerges",
          "en",
          3,
          "Anxious Israelis watched election results take shape. Weeks of negotiating could lie ahead.",
        ),
        item("DW Türkçe", "İsrail seçimleri: Netanyahu önde, hükümet kurabilecek mi?", "tr", 4),
        item(
          "Al Jazeera",
          "Israelis await final election results as Netanyahu remains far from defeated",
          "en",
          1,
        ),
        item("BBC Türkçe", "Seçimi kaybeden Flávio Bolsonaro Brezilya'dan kaçtı", "tr", 2),
        item(
          "The Guardian",
          "Flávio Bolsonaro on flight to Miami after fleeing Brazil amid election defeat",
          "en",
          1,
        ),
        item(
          "France 24",
          "US midterms: Slashing of food stamps in Arizona angers voters",
          "en",
          30,
        ),
        item("Old", "Old election news", "en", 60),
      ],
      now,
    );
    expect(b.world.map((s) => s.sources.length)).toEqual([3, 2, 1]);
    expect(b.world[0]?.summary).toBe(
      "Anxious Israelis watched election results take shape. Weeks of negotiating could lie ahead.",
    );
  });
  it("summaries drop boilerplate and stay short", () => {
    expect(
      shortSummary(
        "<p>Parliament passed the budget after a long night.</p> Continue reading...",
        "x",
      ),
    ).toBe("Parliament passed the budget after a long night.");
    expect(shortSummary("Same as title", "Same as title")).toBeNull();
    expect(shortSummary("a".repeat(400), "x")!.length).toBeLessThanOrEqual(260);
  });
});

// Headlines from real feeds (1 November 2026).
describe("all-news grouping", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 10, 1, h)).toISOString();
  const row = (source: string, title: string, h = 10, section: string | null = null) => ({
    source,
    title,
    date: at(h),
    section,
  });
  it("same story across outlets and Turkish suffixes", () => {
    expect(
      sameListStory(
        "CHP, Özgür Özel'i arşivinden kaldırdı",
        "CHP arşivine de butlan: Özgür Özel dönemi tamamen silindi",
      ),
    ).toBe(true);
    expect(
      sameListStory(
        "Bakırköy Belediyesi soruşturmasında 39 kişi tutuklandı",
        "Bakırköy Belediyesine yolsuzluk soruşturması: 39 tutuklama",
      ),
    ).toBe(true);
  });
  it("shared generic words or one place name are not enough", () => {
    expect(
      sameListStory(
        "Sarıgül soruşturmasında yeni operasyon: 10 kişi gözaltına alındı",
        "Fon soruşturmasında yeni gelişme: Borsa İstanbul Genel Müdürü Ergun gözaltına alındı",
      ),
    ).toBe(false);
    expect(
      sameListStory(
        "Denizli'de Merkezefendi Belediyesi'ne yönelik soruşturmada 5 şüpheli tutuklandı",
        "Bakırköy Belediyesi soruşturması: 39 kişi tutuklandı",
      ),
    ).toBe(false);
    expect(
      sameListStory(
        "Seoul fears being sidelined as US reaches out to North Korea",
        "FBI says North Korea behind $6 billion Binance crypto theft",
      ),
    ).toBe(false);
  });
  it("groups newest-first, counts outlets once, keeps sections and time apart", () => {
    const g = groupSameStory([
      row("Diken", "Galatasaray ikinci başkanı Metin Öztürk istifa etti", 12),
      row("Karar", "Galatasaray 2'nci Başkanı Metin Öztürk istifa etti", 11),
      row("Karar", "Galatasaray Başkanı Metin Öztürk'ün istifası sonrası ilk açıklama", 10),
      row(
        "BBC World",
        "These firms you've never heard of are feeding fears the AI bubble could burst",
        9,
      ),
      row(
        "BBC Technology",
        "These firms you've never heard of are feeding fears the AI bubble could burst",
        9,
        "tech",
      ),
      row("TRT Haber", "Galatasaray'da ikinci başkan Metin Öztürk istifa etti", 9, "turkey"),
      row("Bianet", "Galatasaray ikinci başkanı Metin Öztürk istifa etti", -40),
    ]);
    expect(g.map((x) => [x.lead.source, x.others.length, x.outlets])).toEqual([
      ["Diken", 2, 2],
      ["BBC World", 1, 2], // identical headline merges across sections
      ["TRT Haber", 0, 1], // other section
      ["Bianet", 0, 1], // two days earlier
    ]);
  });
  it("foreign-policy outlets land in Dış politika", () => {
    expect(
      classify({
        title: "The Gulf Isn't Ready for a Renewed Iran War",
        lang: "en",
        group: "analysis",
      }),
    ).toBe("foreign");
    expect(
      classify({ title: "Mongolia's Quiet Balancing Act", lang: "en", group: "analysis" }),
    ).toBe("foreign");
  });
  it("a foreign constitutional court is not Turkish politics", () =>
    expect(classify(tr("Polonya'da kriz: Polis Anayasa Mahkemesi'ni kuşattı"))).not.toBe("turkey"));
});

describe("Bilkent timetable", () => {
  it("50-minute slots with lunch after the 4th class", () => {
    expect(blockTimes(2, 2)).toEqual({ start: "10:30", end: "12:20" });
    expect(blockTimes(7, 3)).toEqual({ start: "16:30", end: "17:20" });
    expect(slotsOf("15:30:00", "17:20:00")).toEqual([6, 7]);
    expect(slotsOf("10:00", "11:00")).toEqual([1, 2]);
    expect(gridRow(3)).toBe(5);
    expect(gridRow(4)).toBe(7); // one row reserved for lunch
  });
  it("what is on now", () => {
    expect(currentSlot("08:45")).toBe(0);
    expect(currentSlot("09:25")).toBe("break");
    expect(currentSlot("12:40")).toBe("lunch");
    expect(currentSlot("18:00")).toBeNull();
  });
});

describe("places", () => {
  it("reads name and coordinates from a Google Maps link", () => {
    const p = parseMapsUrl(
      "https://www.google.com/maps/place/Caf%C3%A9+de+Flore/@48.8541,2.3326,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d48.854169!4d2.332539",
    );
    expect(p).toMatchObject({ name: "Café de Flore", lat: 48.854169, lng: 2.332539 });
    expect(parseMapsUrl("https://maps.app.goo.gl/AbCdEf")).toMatchObject({ name: null, lat: null });
    expect(parseMapsUrl("https://evil.example/maps/place/x")).toBeNull();
    expect(parseMapsUrl("not a url")).toBeNull();
  });
  it("falls back to a Maps search", () => {
    expect(mapsLink({ name: "Kuğulu Park", city: "Ankara" })).toBe(
      "https://www.google.com/maps/search/?api=1&query=Ku%C4%9Fulu%20Park%2C%20Ankara",
    );
    expect(mapsLink({ name: "x", maps_url: "javascript:alert(1)" })).toContain(
      "google.com/maps/search",
    );
  });
});
