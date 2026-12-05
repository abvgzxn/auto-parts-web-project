# Wellcar

Одностраничный сайт магазина автозапчастей и моторных масел в Калязине.
Основной домен: https://well-car.ru.

## Стек

- Next.js 16.4.0, App Router и React 19.3.0.
- TypeScript, Tailwind CSS v4, ESLint.
- Arimo через `next/font/google`, изображения через `next/image`.

## Текущая архитектура

Проект собирается в Next.js Static Export. Production на виртуальном хостинге
Beget Blog обслуживает готовый каталог `out/` как статические файлы; Node.js,
`next start`, systemd и отдельный сервер приложений в production не нужны.

GitHub Actions выполняет lint, TypeScript, build, E2E и проверку SHA-256 manifest.
Только проверенный artifact из успешного запуска для `main` может быть опубликован
на Beget. Деплой использует `scripts/beget/deploy.sh`, а ручной и автоматический
rollback — `scripts/beget/rollback.sh`.

Основная страница находится в `src/app/page.tsx`, компоненты — в
`src/components`, контакты магазина — в `src/lib/site-config.ts`.
Требования к работе и дизайну описаны в `AGENTS.md` и `docs/design.md`.

## Локальный запуск

Требуются Node.js **>=20.9.0** и npm. Предпочтительна поддерживаемая LTS-версия Node.js.
Установите зависимости по `package-lock.json`:

```bash
npm ci
npm run dev
```

Сайт доступен по адресу http://localhost:3000.

## Проверки и production-запуск

```bash
npm run lint
npx tsc --noEmit --incremental false
npm run build
npm run serve:static
```

`npm run serve:static` проверяет каталог `out/`, который публикуется на Beget.
Сначала нужен `npm run build`; `npm run start` не используется в production.
Для сборки требуется доступ к Google Fonts: `next/font/google` скачивает Arimo
и затем отдаёт файлы шрифта с сайта без запросов посетителя к Google.

Production использует Static Export: на Beget публикуется только `out/`, без
Node.js и `next start`. Изображения отдаются как обычные статические файлы.

## CI/CD и Beget

Инструкция по deploy-ключу, GitHub Variables/Secrets, резервным копиям и
откату находится в `docs/beget-deployment.md`. CI сохраняет проверенный `out/`
как artifact; только успешный job для `main` может его опубликовать.

Smoke-тесты production запускаются только с явно заданным `SMOKE_BASE_URL`:

```bash
SMOKE_BASE_URL=https://well-car.ru npm run test:smoke
```

## Перед публикацией

1. Выполните lint, проверку TypeScript и production-сборку.
2. Проверьте production-сайт при ширине 320, 375, 768, 1024 и 1280 px:
   отсутствие горизонтальной прокрутки, читаемость Hero и переносы кнопок.
3. Пройдите страницу клавиатурой: skip-link, видимый фокус, мобильное меню
   и переходы по якорям.
4. Проверьте оба телефона, email, диалог MAX, карту и актуальность режима работы.
5. Проверьте HTTPS на well-car.ru и постоянное перенаправление с HTTP.
   Междоменные 301-редиректы и почтовые DNS-записи не изменяйте без отдельной
   задачи владельца домена.
6. Проверьте загрузку изображений, включая Hero WebP как статические файлы,
   favicon, `/robots.txt`, `/sitemap.xml`, canonical, социальное превью и JSON-LD.
7. Проверьте зависимости командой `npm audit` без автоматического исправления.
   Измерьте производительность production-сайта в Lighthouse; LCP и CLS
   оценивайте по измерениям, а не только по успешной сборке.
8. Подтвердите право использования фотографий и актуальность коммерческих
   утверждений. Сроки поставки уточняются в магазине и не гарантируются сайтом.

Эксплуатационная документация: `docs/beget-deployment.md`.

Интеграция Яндекс Метрики и порядок проверки согласия описаны в
`docs/yandex-metrika.md`.
