# Male Figure — 3D Viewer

Интерактивный просмотрщик мужской 3D-фигуры на Three.js.

Тело — **MakeHuman / Innerscene adult male** (**CC0**). Анатомия — чистая органическая геометрия (скан давал артефакты на стыке). **18+**.

Исходный скан We Are Beautiful остаётся в `public/models/` (см. ATTRIBUTION.md), но в сцене не используется.

## Запуск

```bash
npm install
npm run dev
```

Открой адрес Vite (по умолчанию `http://127.0.0.1:4731`).

## Управление

- ЛКМ — вращение
- Колесо — зум
- ПКМ — панорама
- Слайдер «Размер» — масштаб анатомии
- «Поворот авто» — автоповорот

## Ассеты

- `public/models/male-base.glb` — CC0 MakeHuman-based male (Innerscene library)

## Стек

Vite · TypeScript · Three.js · GLTFLoader
