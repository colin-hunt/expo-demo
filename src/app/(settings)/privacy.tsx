import { Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTheme } from "@/components/theme-provider";
import { Text } from "@/components/ui/text";
import { useMarkInteractive } from "@/hooks/use-mark-interactive";

const LAST_UPDATED = "October 6, 2026";
const CONTACT = "colin@cloin.lol";

type Block = string | { bullets: string[] };

const SECTIONS: { heading: string; body: Block[] }[] = [
  {
    heading: "Summary",
    body: [
      "Baggins keeps your packing lists on your device. There are no accounts, and we never see your lists, items, tags or photos.",
      "The app sends a small amount of technical data to Expo, the platform it is built on, so it can receive updates and so we can see how often it launches and how fast it runs. That data has no name, email or list content in it. We do not sell data, show ads or track you across other apps.",
      "This policy covers the Baggins app on iOS, Android and the web.",
    ],
  },
  {
    heading: "Information the app keeps",
    body: [
      "Everything you put into Baggins is stored only in a database on your device. On the web, it is stored in your browser's storage for the site.",
      {
        bullets: [
          "Packing lists, items and tags: on your device, never sent to us.",
          "Item photos: on your device, inside the app's database, never sent to us.",
          "Settings, such as theme: on your device, never sent to us.",
          "Backup files you export: wherever you choose to save or share them.",
        ],
      },
      "Baggins has no sign-in and does not ask for your name, email address, contacts or location.",
    ],
  },
  {
    heading: "Device permissions",
    body: [
      "Baggins asks for a permission only when you use the feature that needs it, and you can say no and keep using the rest of the app.",
      {
        bullets: [
          "Camera: to take a photo of an item when you choose to.",
          "Photo library: to pick an existing photo for an item when you choose to.",
        ],
      },
      "A photo you add is shrunk and saved inside the app's database on your device. Baggins does not read your photo library in the background or upload photos anywhere.",
    ],
  },
  {
    heading: "Services the app talks to",
    body: [
      "Baggins is built and delivered with Expo. The app sends Expo technical data for three purposes. None of it includes your lists, items, tags, photos or anything that names you.",
      {
        bullets: [
          "App updates (EAS Update): platform, app version, update channel and the version of the app's code already installed, when the app checks for an update, usually at launch.",
          "Usage counts (EAS Insights): a launch event with a random installation ID, app version, platform and operating system version, each time the app launches.",
          "Performance and errors (EAS Observe): how long the app takes to start and open each screen, the screen's name in the app, details of app errors and crashes, and a few app events (creating, locking and finishing a trip, exporting or restoring a backup) with counts such as how many items a trip has, with the same random installation ID, while the app is in use.",
        ],
      },
      "The random installation ID is created by the app on your device. It is not linked to your name, email, advertising ID or other apps. It resets if you delete the app or clear its data.",
      "Expo handles this data as our service provider under its own privacy policy (expo.dev/privacy). Apple, Google and your browser may also collect data when you download or use the app, under their own policies.",
    ],
  },
  {
    heading: "Sharing, backups and export",
    body: [
      "Your data leaves your device only when you send it somewhere yourself.",
      {
        bullets: [
          "Export: Settings can export your whole database as a JSON file. You choose where it goes, through your device's share sheet or save dialog. We never receive a copy.",
          "Import: you can restore from a backup file you pick. The file is read on your device only.",
          "Copy: text you copy goes to your device's clipboard.",
        ],
      },
      "We do not sell, rent or share your information with anyone, and we do not use it for advertising.",
    ],
  },
  {
    heading: "Keeping and deleting your data",
    body: [
      "You control everything the app stores. Delete an item, tag or photo in the app and it is removed from your device. Uninstall the app, or clear the site's data on the web, and the whole database goes with it. Backup files you exported stay wherever you saved them until you delete them.",
      "Expo keeps the technical data described above for as long as its own retention policies allow. Because it is tied only to a random installation ID, we cannot look it up by person. Email us if you want us to ask Expo to delete it.",
    ],
  },
  {
    heading: "Children",
    body: [
      "Baggins is a general-audience app and is not directed at children under 13. It does not knowingly collect personal information from anyone, including children.",
    ],
  },
  {
    heading: "Changes to this policy",
    body: [
      "If the app starts handling data differently, we will update this page and the date at the top before the change ships.",
    ],
  },
];

export default function PrivacyScreen() {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  useMarkInteractive();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        width: "100%",
        maxWidth: 720,
        alignSelf: "center",
        padding: spacing.lg,
        paddingBottom: insets.bottom + spacing.xxl,
      }}
    >
      <Text variant="title">Privacy Policy</Text>
      <Text variant="caption" muted style={{ marginTop: spacing.xs }}>
        Last updated {LAST_UPDATED}
      </Text>

      {SECTIONS.map((section) => (
        <View key={section.heading} style={{ marginTop: spacing.xl, gap: spacing.sm }}>
          <Text variant="heading" accessibilityRole="header">
            {section.heading}
          </Text>
          {section.body.map((block, i) =>
            typeof block === "string" ? (
              <Text key={i}>{block}</Text>
            ) : (
              <View key={i} style={{ gap: spacing.xs }}>
                {block.bullets.map((bullet) => (
                  <Text key={bullet}>{`•  ${bullet}`}</Text>
                ))}
              </View>
            )
          )}
        </View>
      ))}

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <Text variant="heading" accessibilityRole="header">
          Contact
        </Text>
        <Text>
          Questions or requests about this policy:{" "}
          <Text
            color={colors.accent}
            accessibilityRole="link"
            onPress={() => Linking.openURL(`mailto:${CONTACT}`)}
          >
            {CONTACT}
          </Text>
        </Text>
      </View>
    </ScrollView>
  );
}
