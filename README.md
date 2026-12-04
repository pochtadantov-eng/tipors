# Male Figure — 3D Viewer

Интерактивный просмотрщик мужской 3D-фигуры на Three.js.

Тело — **реальный adult male base mesh** (MakeHuman / Innerscene, **CC0**), не сборка из капсул. Анатомия добавлена поверх mesh. **18+**.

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
