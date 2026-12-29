# What happens with your data

There is no account, no counting of users and no server of ours. We, who make this helper, get nothing from your PC.

| What | Why | Where it goes | How long it stays |
| --- | --- | --- | --- |
| The picture on your screen: where you point, when you press a key, and by itself while the game's page with your ranks, the Freight Manager, a refinery terminal, a trade kiosk or a shop for gear is open | To find the name of a thing, your ranks, money and finished jobs, what lies in your storage, refinery orders and prices | Nowhere, unless you share prices (see below). It is read in the memory of this PC | It is not kept, except the pictures for UEX (see below). What was read (such as a rank, an amount or a price) is saved in the helper's folder. Each kind of reading can be switched off under **Settings**, **Hover panel** |
| Whether one of the helper's own nine keys is down, while the game is in front | So that they work in the game | Nowhere | Not at all |
| What the game tells, if you connect it: money, CrimeStat, place, ship, fuel, tracked job, hunger and thirst, whether you are down | To fill in what you would have to type, to tick off a point of a map once you are there, and to help when something happens | Nowhere | Money with its times, CrimeStat, ship, last place and finished guide steps until you delete them. The rest until the helper closes |
| The passphrase of the game's data service | To connect to the game | Only to the game on this PC | Locked with your Windows account until you press **Forget the passphrase** |
| What the helper works out from that: the cargo in your ship, your trade log, what your last 30 sessions brought, jobs that were done | To show what you have, what paid best and what to do next | Nowhere | Until you delete them |
| Your refinery orders: what comes out, the fee, the time, the method and the refinery, read at the terminal or typed in by you | To show what each refinery and method takes from you | Nowhere | Until you delete them |
| Prices you saw at kiosks and in shops, with the shop | For your own trade runs | Nowhere, unless you share them (see below) | A week |
| Money you split with friends: the names you typed, who paid what, and the last 20 you finished | To work out who gets what. **Copy** puts that on your clipboard, and you paste it where you want | Nowhere | Until you delete them |
| Places you marked as dangerous, with the words you wrote. Please write no names of other players | To warn you there, and to leave them out of runs and loops if you want | Nowhere | They stop warning after 7 days unless you keep them, and are saved until you delete them |
| The loop you fly, what each round brought and how many minutes you take to fill your ship | To rank loops by what they bring you, and to tell you when another one is better | Nowhere | Until you delete them |
| Your goals, how far you are on each way and its map, notes, answers and settings | So that they are there next time | Nowhere | Until you delete them |

What the helper shows over the game is left out of screenshots, streams and recordings. If you turn on **Show it in streams and recordings**, everybody who watches sees it too, with the job you track, where you are and prices. You can turn it off again at any time.

## If you share prices with UEX

This is off until you set it up yourself. UEX is a site where players report prices, and it is not ours.

- **What goes there:** the prices you ticked, how much of it the shop has, the shop, when you saw them, the version of the game, and your own two codes of UEX (your secret key and the access token of your app there), so that UEX knows who reports. In your first 90 days UEX wants a picture too: the part of your screen with those prices. You can see each picture under **Prices you saw**, and leave it out, until it goes.
- **When:** when you press **Send to UEX**. If you turn on **Send prices once I named the shop**, also by itself, 20 seconds after you named the shop, unless you press **Stop**. If only the stock moved, the same price doesn't go again for half an hour. That switch is off until you turn it on. Prices far from what others reported, or without a picture, always wait for your press.
- **Which shop:** you pick it. If the screen of the shop itself gives it away, the helper fills it in. Before such prices go by themselves, a word comes up over the game, and you have 20 seconds from there.
- **When you save a code or check them:** the helper asks UEX whether it knows your codes and has accepted you as a reporter.
- **What never goes there:** the place that the game tells, your money, your ship, or anything else the game says.
- **Who sees it:** everybody can see your reports and pictures on UEX. To have one removed there, ask UEX.
- **How long it stays here:** both codes are locked with your Windows account until you remove them. While a key is saved, the helper keeps a picture of the 12 newest kiosks and shops at most, until its prices are sent, for a day at most.

## What the internet sees

The helper asks these sites for their lists and pages: UEX, CStone, the Star Citizen Wiki and its API, the RSI status page and GitHub. It asks GitHub also for new versions of itself. They see your internet address, as with every web page, and that a helper like this one asks. If you open the page of a ship, a job or another thing, the wiki may be asked about that one thing. If you open the old prices of a cargo, UEX is asked for the reports about it at the five best places and at a place you press. Nothing about you or your game goes along. The only exception is what goes to UEX once you set up sharing, as said above.

## Delete it

Under **Settings**, **What is saved** you can delete each kind by itself. To delete all of it, uninstall the helper and delete its folder in `%APPDATA%`.

## Questions and faults

Write under [Issues](https://github.com/WheelLife-EUC/haulers-handbook/issues). Everybody can read it there, so leave out your passphrase and private things.
