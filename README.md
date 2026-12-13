# Dustline — physics motocross (GLM version)

A side-scrolling 2D motocross game in the browser, built with TypeScript, [Planck.js](https://piqnt.com/planck.js/) (Box2D physics) and Vite. Balance the bike with the throttle and your body weight, and get over the hills and jumps without a crash. This folder is one of several versions of the same game idea, each made with a different AI coding model: [bike-game](https://github.com/mehditalebidev/bike-game), [bikegame-deepseek](https://github.com/mehditalebidev/bikegame-deepseek), [bikegame-glm](https://github.com/mehditalebidev/bikegame-glm) and [bikegame-kimi-k3](https://github.com/mehditalebidev/bikegame-kimi-k3).

## Features

- Rigid-body physics for the bike, the wheels and the rider.
- Headless physics probes and an end-to-end test in `test/` (Playwright).

## Run it locally

1. Install Node.js 20 or later.
2. Install the dependencies:

   ```bash
   npm install
   ```

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open the URL that Vite shows (usually <http://localhost:5173>).

To make a production build in `dist/`, run `npm run build`. You can host `dist/` on any static host.

## Contributing

Contributions are welcome.

1. Fork the repository and make a branch for your change.
2. Make your change. Run `npm run build` and make sure that it passes.
3. Do not commit secrets, `.env` files or personal data.
4. Open a pull request. Describe what you changed and why.

For a large change, open an issue first so that we can discuss it.

## License

MIT. See [LICENSE](LICENSE).
