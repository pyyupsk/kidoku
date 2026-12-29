# create-kidoku

Create a LINE bot with TypeScript, Hono and Cloudflare Workers in one command.

```sh
bun create kidoku my-bot
```

`npm create kidoku my-bot` works too. The command makes a folder with a bot that answers `ping` and has a sample card in `cards/order.ts`, and prints the next steps. You can chat with the bot in your browser first, because the [sandbox](https://github.com/pyyupsk/kidoku/tree/main/packages/sandbox#readme) acts as LINE on your computer. You can also change the card there and save it in its file. To put the bot online, you need a Cloudflare account and a LINE Official Account.

See [kidoku](https://github.com/pyyupsk/kidoku/tree/main/packages/kidoku#readme) for what the bot can do.

## License

[MIT](https://github.com/pyyupsk/kidoku/blob/main/LICENSE) License © 2026 [Pongsakorn Thipayanate](https://github.com/pyyupsk)
