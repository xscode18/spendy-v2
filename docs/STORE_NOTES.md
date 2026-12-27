# Will the app stores accept Sendy?

Checked 27 December 2026. This is information, not legal advice, and it does not ask you to change the game.

## Short answer

- **Apple: rejection is likely.** Its current rules name "drinking games" as a kind of app that does "not add value to the App Store". A separate rule bans encouraging "excessive amounts of alcohol".
- **Google Play: a real risk, but better odds.** Its rules ban showing "excessive, binge or competition drinking" in a good light. Several drinking games are listed there.
- **The website or installable web app needs no store approval.** These store rules do not apply to it.
- **The Snapchat and TikTok names are a smaller problem** than the drinking.

**How I checked.** I read Apple's rules directly. They are marked "Last Updated: October 16, 2026". Google's help site was blocked from this session, so Google quotes come from search results and should be checked on the linked pages. Likelihoods are my judgement, not published figures.

## Apple's rules

All quotes are from the [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/).

### 4.3(b) Spam: the biggest problem

> "Other kinds of apps, such as drinking games, Kama Sutra, fart, and burp apps, are mediocre, low-quality, or low-effort and do not add value to the App Store. Repeated submissions of this kind may lead to removal from the Apple Developer Program."

- Until June 2026, the rule reportedly allowed such apps if they gave "a unique, high-quality experience" ([MacRumors](https://www.macrumors.com/2026/06/09/app-store-guidelines-low-quality-apps/), seen in search results).
- That kind of exception now covers a different group (dating, flashlight, wallpaper and similar). The drinking games sentence has none, so better graphics may not help.
- **Resubmitting again and again could put your whole developer account at risk.** If you have other apps, that matters.
- Older drinking games, such as [Picolo](https://apps.apple.com/app/id1001473964), still appear on the App Store. That does not mean a new one will be accepted.
- Developers have described drinking and party card games being refused under this rule ([example 1](https://developer.apple.com/forums/thread/744164), [example 2](https://developer.apple.com/forums/thread/812849), seen in search results).

### 1.4.3 Alcohol

> "Apps that encourage consumption of tobacco and vape products, illegal drugs, or excessive amounts of alcohol are not permitted. Apps that encourage minors to consume any of these substances will be rejected."

One developer reported Apple calling their app a "drinking game" whose main purpose was encouraging too much alcohol ([forum post](https://developer.apple.com/forums/thread/676035), seen in search results).

### 1.4.5 Risky activities

> "Apps should not urge customers to participate in activities (like bets, challenges, etc.) or use their devices in a way that risks physical harm to themselves or others."

This could apply to chugging and shotgunning, and to push-ups or planks while drinking.

### 4.2 Minimum functionality

> "Your app should include features, content, and UI that elevate it beyond a repackaged website."

Sendy is a full 3D game that can run offline, so this is a smaller worry. Bundling the game in the app and using native vibration and sharing helps. An app that only opens your website would be much weaker.

### Other Apple rules that touch Sendy

| Rule | What it says | Why it matters |
|---|---|---|
| 1.1.6 | "Apps that enable anonymous or prank phone calls or SMS/MMS messaging will be rejected." | Two dares involve an unexplained call and a text sent from someone else's phone. The app sends nothing itself. |
| 2.3.6 | "Answer the age rating questions in App Store Connect honestly" | You must declare the alcohol. |
| 2.3.8 | Icons, screenshots and previews must "adhere to a 4+ age rating even if your app is rated higher" | Store pictures cannot lean on drinking. |
| 5.1.1(i) | "All apps must include a link to their privacy policy" | Needed even if you collect nothing. |
| 5.2.1 | "Don't use protected third-party material such as trademarks... without permission" | Snapchat and TikTok names. |

## Google Play's rules

### Tobacco and Alcohol

> "Portraying excessive drinking favorably, including the favorable portrayal of excessive, binge or competition drinking is not allowed."

> "Depicting or encouraging the use or sale of alcohol or tobacco to minors is not allowed."

Source: [Google Play Developer Program Policy](https://support.google.com/googleplay/android-developer/answer/13438822), seen in search results. Google does not number these rules. A [newer version](https://support.google.com/googleplay/android-developer/answer/18977446) dated 9 December 2026 also exists, and I could not compare the two.

A race where players chug and shotgun can fairly be read as "competition drinking". I found no public report of Google removing a drinking game for this, and several are listed, including [Drinkopoly](https://play.google.com/store/apps/details?id=com.gtm.drinkinggamefun).

### Other Google rules that touch Sendy

- **Dangerous acts:** Google bans apps that promote "self harm, suicide, eating disorders, choking games or other acts where serious injury or death may result" ([policy](https://support.google.com/googleplay/android-developer/answer/9878810), seen in search results). Sendy's dares are mild. Fast drinking is the only close fit.
- **Website wrappers:** the spam policy targets apps that mainly show a website without its owner's permission ([policy](https://play.google.com/about/spam-min-functionality/spam/made-for-ads/), seen in search results). You own Sendy, so this is low risk. There is also a rule against apps with very little in them.
- **Trademarks:** misuse means using a mark "in a way that is likely to cause confusion as to the source of that product" ([policy](https://support.google.com/googleplay/android-developer/answer/9888072), seen in search results).
- **Testing:** personal accounts opened after 13 November 2023 must run a closed test with at least 12 people for 14 days in a row before launch ([Google](https://support.google.com/googleplay/android-developer/answer/14151465), seen in search results).

## Age ratings

**Apple** now uses 4+, 9+, 13+, 16+ and 18+. "Frequent alcohol, tobacco, or drug use or references" means **18+** in Apple's standard ratings ([Apple](https://developer.apple.com/help/app-store-connect/reference/age-ratings)). Expect Sendy to be 18+. In some countries the label differs: 19+ in South Korea and A16 in Brazil for the same answer.

Apple also added questions about location sharing and dating features, due by 12 January 2027 ([Apple](https://developer.apple.com/news/?id=yxkh08us)). Sendy's answer to both is no.

**Google** uses a questionnaire run by IARC, a group of rating boards, and each region then shows its own label. Apps without a rating can be removed, and false answers can lead to removal ([Google](https://support.google.com/googleplay/android-developer/answer/9898843), seen in search results). A whisky tasting game there shows "Mature 17+" with "Use of Alcohol" ([Drams](https://play.google.com/store/apps/details?id=app.drams), seen in search results). Expect Mature 17+ or higher. I could not confirm the European rating.

A high age rating does not excuse the content. Apple's rules 1.4.3 and 4.3(b) apply at any rating.

## Snapchat and TikTok names

- The game uses the words "Snap", "Snapchat" and "TikTok" with a plain camera and play icon. It does not use their logos or connect to their services.
- Naming a product just to refer to it is often allowed in law, but reviewers can still object or ask for proof of permission.
- **Snap** tells developers not to "suggest any endorsement, partnership, or affiliation" and not to use its ghost logo or make its yellow the main colour ([Snap](https://developers.snap.com/snap-kit/app-review/brand-guidelines), seen in search results). Those rules are written for apps that connect to Snapchat.
- **TikTok** says apps may not use its logos, icons or designs without written permission ([TikTok](https://developers.tiktok.com/doc/getting-started-design-guidelines), seen in search results).
- The risk rises if either name or look appears in the app name, icon, screenshots or keywords.

## What in this game could cause rejection

From `game/board.js` and the in-game menu. Likelihood means the chance that a reviewer raises it.

| What is in the game | Apple | Google | Why |
|---|---|---|---|
| It is a drinking game at all | **High** | Low to medium | Apple 4.3(b) names the category |
| Chug tiles: "Drink for 10 seconds straight" (2 on the board) | **High** | **High** | Fast drinking on a countdown |
| Shotgun tile: "Grab a fresh can and shotgun it", button "Crushed it" | **High** | **High** | Looks like binge drinking, and praised |
| Finish tiles: "Finish whatever is left in your cup" (2, just before Win) | **High** | Medium to high | Pushes players to empty a cup |
| "10 sips" tiles, "Count them out loud. The table is listening." | Medium to high | Medium | Large amounts with group pressure |
| Mode named "Full send", "nothing held back" | Medium | Medium | Presents the heaviest option as the default |
| Racing to win while drinking | Medium | Medium to high | Google names "competition drinking" |
| No age check or legal drinking age notice | Medium | Medium | Both stores forbid encouraging minors |
| Snap tile: the group posts "anything they want" on your story | Low to medium | Low | Embarrassment and consent, plus the brand name |
| TikTok tile | Low to medium | Low | Brand name, and filming while drinking |
| Dare: a text sent from your phone by someone else | Low to medium | Low | Privacy, and close to Apple's prank message rule |
| Dare: call a friend and sing, "no explanation" | Low | Low | Close to Apple's prank call rule |
| Dares: last 5 photos, swap clothing, change profile picture | Low | Low | Privacy and comfort |
| Push-ups and planks | Low | Low | Exercise while drinking |
| Name "Sendy" | Low to medium | Low to medium | Other Sendy apps exist, and a US trademark is [listed as live](https://markinton.com/trademark/sendy-90686096) for computers and electronics (seen in search results). A trademark lawyer should check this. |

**How much drinking that adds up to.** I simulated 20,000 full games with 4 players. On average each player is told to take about 21 sips, plus 1.6 chug, shotgun or empty-your-cup cards, over about 10 rounds. In about a quarter of games, one player gets four or more of those heavy cards. A reviewer who plays a full game will probably see them.

**What already works in your favour:**

- "Anyone can skip any card, no questions" in the menu, and a Skip link on drink cards
- A water round every 4 rounds
- An "Easy night" mode and a "No booze" mode
- No alcohol sales, brands, adverts, accounts or data collection found in the code

These help your case with a reviewer, but they do not cancel the rules above.

## Your options

1. **Website or installable web app.** No store review. This is the safest way to ship the game exactly as it is.
2. **Google Play.** Possible, with a real chance of refusal. In what I saw, Google says a rejected submission does not by itself harm your account, but a suspension of a live app is more serious.
3. **Apple App Store.** You can submit once and see. If the answer is 4.3(b), appeal once with your reasons instead of resubmitting repeatedly, because of the account warning in that rule.

Rules and reviewers change. Check the linked pages again just before you submit.
