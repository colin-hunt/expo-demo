# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## App variants

Three builds of this project install side by side on one device. Each has its own
bundle identifier, name, icon, and URL scheme:

| Variant | Bundle ID / package | Name | Scheme | Build profile | EAS environment | Update channel |
| --- | --- | --- | --- | --- | --- | --- |
| `production` | `com.colinhunt.expodemo` | expo-demo | `expodemo` | `production` | `production` | `production` |
| `preview` | `com.colinhunt.expodemo.preview` | expo-demo (Preview) | `expodemo.preview` | `preview` | `preview` | `preview` |
| `development` | `com.colinhunt.expodemo.dev` | expo-demo (Dev) | `expodemo.dev` | `development` | `development` | `development` |

`app.config.ts` picks the variant from `APP_VARIANT`. `app.json` stays the base layer
and holds everything that does not vary.

`APP_VARIANT` lives in the EAS environments, so `eas build` and `eas update` read it
with nothing set locally. For local commands, pull it once:

```bash
eas env:pull --environment development   # writes .env.local
npx expo prebuild --clean                # only when the native project should switch identity
```

Pull again after switching variants. With no `.env.local` at all, the config falls
through to the development identity — production identity only ever comes from
asking for it.

The `development` variant is a development build (`expo-dev-client`), and it is the
only variant that answers the `exp+expo-demo` link behind the dev server QR code.
No workflow builds it — make one on demand:

```bash
eas build --profile development --platform ios
```

Check what a variant resolves to:

```bash
npx expo config --json | jq '.name, .ios.bundleIdentifier, .android.package'
```

See the [app variants docs](https://docs.expo.dev/build-reference/variants/).

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
