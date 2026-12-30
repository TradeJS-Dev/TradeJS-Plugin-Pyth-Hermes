# Pyth Hermes для TradeJS

[English](README.md) · [Marketplace](https://tradejs.dev/marketplace/pyth-hermes) · [@pythnetwork/hermes-client 3.1.0](https://www.npmjs.com/package/@pythnetwork/hermes-client)

Показывает цену BTC в долларах и доверительный интервал Pyth с учётом времени публикации и получения данных. Набор pyth-hermes.btcUsd хранит последнее наблюдение BTC/USD. Цена, опубликованная на 10-й секунде и полученная на 13-й, ещё недоступна на 12-й. Через 60 секунд после публикации цена устаревает. Нужен TradeJS с поддержкой dataProviders, начиная с 3.1.31-beta.365.

> **[Риски торговли](https://docs.tradejs.dev/ru/introduction/trading-risks)**
>
> Данные и примеры не являются инвестиционными рекомендациями. Задержки и пропуски в данных могут повлиять на торговые решения и привести к убыткам.

## Установка

Node.js 24 · TradeJS 3.1.31-beta.365 · [Pyth API keys](https://docs.pyth.network/pro/acquire-api-key)

```sh
npm install --save-exact @tradejs/plugin-pyth-hermes
```

Добавьте пакет в существующую конфигурацию проекта в tradejs.config.ts.

```ts
dataProviders: ['@tradejs/plugin-pyth-hermes'],
```

## Пример

Пример проверяет задержку без сети. Для запроса цен задайте на сервере TRADEJS_DATA_PYTH_API_KEY. В меню аккаунта Pyth выберите API keys → New API key. Функция fetchLatest() использует клиент Hermes. Для TradeJS используйте data:sync с параметрами --subjects global --dataset pyth-hermes.btcUsd и текущим интервалом времени.

```sh
node --input-type=module <<'JS'
import { priceAt } from '@tradejs/plugin-pyth-hermes';
const tick = { publishedAt: 10000, receivedAt: 13000, priceUsd: 50000, confidenceUsd: 2 };
console.log(priceAt([tick], 12000)); // null
console.log(priceAt([tick], 13000)?.priceUsd); // 50000
JS
```

Единица котировки — USD. Источник возвращает только текущий снимок. Загрузка истории и отправка заявок не поддерживаются. Для сетевых запросов нужен ключ API Pyth с правом чтения потока.

## Локальная проверка

```sh
corepack enable
yarn install --immutable
yarn checks
```

MIT · [TradeJS](https://tradejs.dev)
