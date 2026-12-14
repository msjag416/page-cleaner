# How Page Cleaner Works

Page Cleaner is one web page that removes content from a Facebook Page you manage. It's at https://msjag416.github.io/page-cleaner/ and the whole tool is the single file `index.html`. There's no server and no monthly bill. GitHub hosts the file for free, and your browser does all the work.

## The two places it connects to

The page connects only to Facebook. It loads Facebook's sign-in code (the "JavaScript SDK") from connect.facebook.net, and every request after that goes to Facebook's Graph API, which is the system Facebook gives developers to read and change Pages. GitHub only sends your browser the file. It doesn't see your sign-in or anything the tool does.

## The Meta app behind it

Facebook won't let a web page change a Page unless the request comes through an "app" registered on developers.facebook.com. JoAnne's app is called **Page Cleaner**, App ID **1401476141891950**, created December 14, 2026 under her Facebook login, contact email msjag416@gmail.com.

The app uses the use case "Manage everything on your Page" and asks for three permissions. These are pages_show_list (see which Pages you manage), pages_read_engagement (read the posts, photos and videos on the Page) and pages_manage_posts (delete them). The sign-in box is set up as a Facebook Login for Business "configuration" named **Page Cleaner login**, ID **2037238570607011**, using a user access token. The app only accepts sign-ins from msjag416.github.io.

The app is in Development mode and should stay that way. In Development mode only people with a role on the app (JoAnne as the administrator) can sign in. So anyone else who finds the web address can't use it on any Page. Facebook doesn't need to review the app as long as it stays in Development mode.

## What happens when you use it

**Sign in.** The button sends the tab to Facebook's sign-in page (not a pop-up window, since pop-ups can open behind other windows). You pick which Pages to allow and approve the three permissions. Facebook sends the tab back to the tool and gives it a short-term key (an "access token") that lasts about an hour or two. When Facebook also gives it a long-lived key, the tool uses that one, so a run of several hours doesn't stop halfway. The tool takes the key out of the address bar right away. It stays in the open tab only and is gone when you close it.

**Pick your Page.** The tool asks Facebook for the list of Pages you manage, along with a separate key for each Page. You choose one from the drop-down.

**Scan.** The tool asks Facebook for five lists on that Page: scheduled posts, reels, videos, uploaded photos and posts. Facebook sends results 100 at a time, so the tool keeps asking for the next batch until the list ends. Each group shows its count. If Facebook refuses one list, that group says "couldn't check" and the other groups still work.

**Choose and confirm.** You tick the groups you want gone and type the Page name exactly as it appears. There's also a date box. Anything posted on or after that date is kept. The tool always keeps the Page's current profile picture and cover photo, and the two posts that put them up, because deleting those would leave the top of the Page empty. The red Delete button stays grey until you've ticked a group and typed the Page name. This is there so no one deletes the wrong Page by accident.

**Delete.** The tool makes one list from the groups you ticked and removes any item that appears twice (a reel is also a video, for example). It deletes in this order: scheduled posts, reels, videos, photos, then posts. It waits 3 seconds between each delete. It works out to about 1,200 items an hour. A Page with 3,000 items will take around two and a half hours.

## How it handles problems

If Facebook says to slow down (error codes 4, 17, 32, 613 or 80001), the tool waits 15 minutes and tries the same item again. If an item is already gone, for instance a photo that was removed when its post was deleted, it counts it under "Already gone" and goes to the next one. If the sign-in key runs out partway through (error code 190), the tool stops and shows a "Sign in again" button. After you sign in, pick the Page and scan again. The new scan only finds what's still on the Page. Any other error is counted under "Failed" with Facebook's message in the log, and the tool goes on to the next item.

The Pause button stops it after the current item, and pressing Resume starts it again. While it's running, the page asks the browser to keep the screen awake, and it warns you if you try to close the tab.

## Limits to know about

The tab has to stay open the whole time. If the computer sleeps or the tab closes, the tool stops, and you'll need to sign in and scan again to finish what's left.

Facebook only lets an app delete photos that the same app uploaded. Photos you uploaded yourself through Facebook can't be removed by this tool. After the first refusal the tool skips the rest of the photos and goes on with everything else. Deleting a post that holds a photo can remove the photo as well, so scan again after a run and delete any photos that are left in Facebook itself.

Deleting through Facebook is permanent. Download your Page information from Facebook first if you want to keep copies of anything.

Facebook doesn't always return every old post in one scan, especially on Pages with years of content. When a run finishes, press "Scan again" to find anything left over. The tool only removes content posted by the Page itself. Posts that visitors left on the Page, comments, and the Page's profile and cover photos aren't touched.

## Where things are

The code is in the GitHub repository msjag416/page-cleaner, and GitHub Pages serves it from the main branch. The page has a "noindex" tag so Google and Bing leave it out of search results. It doesn't need Search Console. To change the delete speed, edit `DELAY_MS` near the top of the script (3000 means 3 seconds). If the app is ever replaced, update `APP_ID` and `CONFIG_ID` in the same spot. The Graph API version is set to v27.0 in `API_VERSION`, which matches the app's settings in December 2026. Facebook retires old versions after about two years, so this number will need to be changed to a newer version.
