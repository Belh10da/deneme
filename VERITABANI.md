# Veritabanı güncellemesi (0004–0008)

Bu bilgisayarda eklenen bazı özellikler veritabanında yeni sütun ve tablolara ihtiyaç duyuyor.
Demo modunda (localhost) her şey çalışır, çünkü demo veriler tarayıcıda durur. Gerçek hesabınla
(Lovable'da yayınlanan sürümde) kullanmadan önce aşağıdaki güncellemeyi **bir kez** çalıştırman gerekir.

## Ne değişiyor

| Güncelleme | Ne ekler | Hangi özellik için |
| --- | --- | --- |
| 0004 | `todos.repeat`, `courses.weekly_target_minutes` | Tekrarlayan görevler, derse haftalık çalışma hedefi |
| 0005 | `finance_expenses.currency` ve `original_amount`, `books.finished_at`, `movies.watched_at`, `book_quotes` tablosu | Euro harcamaları, yıllık okuma/izleme hedefi, kitap alıntıları |
| 0006 | `places` tablosu | Mekanlar ve haritası |
| 0007 | `election_scenarios` tablosunu **siler** | Siyaset Lab kaldırıldı (bu tablodaki kayıtlar geri gelmez) |
| 0008 | `erasmus_items` tablosu | Erasmus rotaları: gezilerin ve Paris bütçen |

Erasmus listesi, Bugün düzeni ve saat dilimi için yeni tablo gerekmiyor; bunlar hesabının kendi
ayarlarında (user metadata) saklanıyor. Erasmus rotalarındaki şehir rehberleri, öneriler, takvim ve
Cep Fransızcası uygulamanın içinde geliyor (`public/erasmus/content.json`); onlar için de tablo gerekmiyor.

## Nasıl çalıştırılır

Hepsi tek dosyada: [`drizzle/manual/apply-0004-0008.sql`](drizzle/manual/apply-0004-0008.sql).
Dosya güvenli yazıldı: iki kez çalışsa da bir şey bozulmaz, bir satır hata verirse hiçbir değişiklik kalmaz.

**Yol 1 – Lovable sohbeti (önerilen):**
1. Kodu Lovable'a gönder (GitHub'a push ya da Lovable'ın senkronizasyonu).
2. Lovable sohbetine şunu yaz: *"drizzle/manual/apply-0004-0008.sql dosyasındaki SQL'i veritabanına migration olarak uygula."*
3. Lovable sana SQL'i gösterip onay isteyecek; `DROP TABLE public.election_scenarios` satırını gördüğünde bunun Siyaset Lab tablosu olduğunu bil ve onayla.

**Yol 2 – Supabase panelin varsa:** SQL Editor'ı aç, dosyanın içeriğini yapıştır, çalıştır.

## Çalıştırdıktan sonra kontrol

- Mekanlar sayfası açılıyor ve mekan eklenebiliyor (0006).
- Finans'ta € ile harcama eklenebiliyor (0005).
- Kitaplar'da alıntı eklenebiliyor (0005).
- Yapılacaklar'da bir göreve "Her hafta" tekrarı verilebiliyor (0004).
- Erasmus rotaları açılıyor; ilk açılışta Claude'daki 4 gezin kendiliğinden aktarılıyor (0008).

Bir hata görürsen hata mesajının tamamını kopyalayıp gönder; dosya tek işlem olarak çalıştığı için
veritabanı yarım kalmaz.
