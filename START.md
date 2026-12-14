# Дохио AI · Монгол хоолой

Энэ багц нь дуу үүсгэх эх кодтой. Бэлэн WAV файл болон TTS загвар багтаагүй. GitHub Actions дээр нэг удаа амжилттай ажилласны дараа дуу гарна. Үндсэн сайт болон загварын файл repository-ийн үндсэн түвшинд байна.

1. ZIP файлыг задална. Хуучин хувилбараас өөрчилсөн зүйлээ хадгална. GitHub дээр үндсэн салбар main мөн эсэхийг шалгана. Өөр бол voice.yml доторх branches мөрийг тохируулна.
2. Add file → Upload files хэсэгт үндсэн хавтас дахь файлуудыг оруулж Commit changes дарна. Зөвхөн 2.1 хувилбарыг шинэчилж байвал index.html, style.css, app.js, speech.js, build_voice.py гэсэн 5 файл хангалттай. README.md нь өмнөх хувилбарын тайлбар. Энэ хувилбарт START.md зааврыг мөрдөнө.
3. Settings → Pages → Build and deployment → Source хэсгээс GitHub Actions сонгоно.
4. ZIP дотор .github/workflows/voice.yml байна. Нуугдсан хавтас харагдахгүй бол доорх хуулбарыг ашиглана. GitHub дээр Add file → Create new file товчоор .github/workflows/voice.yml нэртэй файл үүсгэж доорх yaml кодыг дангаар нь оруулан main салбарт хадгална. Өмнө нь уг файлыг оруулсан бол Actions → Dohio Voice → Run workflow дарна.
5. Actions → Dohio Voice → build дотор WAV clips: 153 мөрийг шалгана. Dynamic ONNX checks passed бол дурын бичвэрийн загвар мөн бэлэн болсон. Анхааруулга гарсан бол зөвхөн бэлэн дуу, төхөөрөмжийн хоолой ажиллана. deploy ногоон болмогц хуудсаа шинэчилнэ. Өмнөх Pages workflow давхар ажиллахаас сэргийлээрэй.
6. Хөрвүүлэгчид САЙН БАЙНА УУ гэж бичээд Унших дарна. Суралцах → Ө → Үсгийн нэр сонсох гэж туршина. Бэлэн хэллэгийг phrases.txt файлаас харна. Төхөөрөмжийн монгол хоолойгүй үед бусад бичвэрт анх удаа том загвар татах зөвшөөрөл асууна. Нэг удаа 100 хүртэл тэмдэгт оруулна. Төхөөрөмжийн санах ой, хурд, браузераас хамаарч удааширч болно.
7. Энэ хувилбар нь Python сервер, төлбөртэй API түлхүүр шаардахгүй. Нийтийн repository ба стандарт ubuntu-latest runner ашиглана. Хувийн repository-ийн хэрэглээний хязгаараа шалгаарай. Үндсэн загвар Meta AI facebook/mms-tts-mon, үсгийн сангийн засвар nugjii/mms-tts-mon-fixed. CC BY-NC 4.0 лицензтэй, арилжааны бус зориулалттай. Загварын холбоос ба лицензийг Төслийн тухай хэсэгт оруулав. Щ-г үргэлжилсэн бичвэрт Ш-ээр ойролцуулна. Үсгийн нэр болон дуудлагыг багштайгаа сонсож нягтлаарай.
8. Бүтээх алхам алдаатай бол Actions хэсгийн улаан мөрийг шалгана. Өмнөх хувилбар руу буцахдаа Pages-ийн өмнөх Source тохиргоог сэргээнэ.

## .github/workflows/voice.yml

```yaml
name: Dohio Voice
on:
  workflow_dispatch:
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: dohio-pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: |
          mkdir public
          cp index.html style.css app.js model.js words.js speech.js classes.json examples.json net.bin centers.bin hand_landmarker.task public/
          python -m pip install torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu
          python -m pip install transformers==4.49.0 'numpy<2' onnx==1.17.0 onnxruntime==1.20.1
          python build_voice.py
      - uses: actions/upload-pages-artifact@v4
        with:
          path: public
  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```
