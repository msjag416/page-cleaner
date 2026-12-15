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

**Posts are split by the app that made them.** Facebook lets an app delete posts made in Facebook, but it refuses posts that another app made (IFTTT, a scheduler and so on). So the scan puts each app's posts in its own group, for example "Posts made in Facebook" and "Posts made by IFTTT".

**Download list (backup).** After a scan, this button saves a spreadsheet file (.csv, opens in Excel or Google Sheets) of everything the scan found: group, date, app, text, link and ID. Do this before deleting.

**Test a few first.** This deletes up to 3 items from each ticked group and then marks each group "Facebook allows" or "Facebook refuses". Refused groups are unticked, with a note to use the Page Cleaner Clicker extension for them. Items deleted in the test are taken off their group's list, so the main run doesn't try them again. Test deletes are permanent like any other delete.

**Choose and confirm.** You tick the groups you want gone and type the Page name exactly as it appears. There's also a date box. Anything posted on or after that date is kept. The tool always keeps the Page's current profile picture and cover photo, and the two posts that put them up, because deleting those would leave the top of the Page empty. The red Delete button stays grey until you've ticked a group and typed the Page name. This is there so no one deletes the wrong Page by accident.

**Delete.** The tool makes one list from the groups you ticked and removes any item that appears twice (a reel is also a video, for example). It deletes in this order: scheduled posts, reels, videos, photos, then posts. It waits 3 seconds between each delete. It works out to about 1,200 items an hour. A Page with 3,000 items will take around two and a half hours.

## How it handles problems

If Facebook says to slow down (error codes 4, 17, 32, 613 or 80001), the tool waits 15 minutes and tries the same item again. If an item is already gone, for instance a photo that was removed when its post was deleted, it counts it under "Already gone" and goes to the next one. If the sign-in key runs out partway through (error code 190), the tool stops and shows a "Sign in again" button. After you sign in, pick the Page and scan again. The new scan only finds what's still on the Page. Any other error is counted under "Failed" with Facebook's message in the log, and the tool goes on to the next item. If Facebook refuses 10 items in a row from the same group, the tool skips the other items in that group (and marks it "Facebook refuses") instead of spending hours on items it can't delete. Photos are handled the same way, so the old photo-only rule was folded into this one.

The Pause button stops it after the current item, and pressing Resume starts it again. While it's running, the page asks the browser to keep the screen awake, and it warns you if you try to close the tab.

## Limits to know about

The tab has to stay open the whole time. If the computer sleeps or the tab closes, the tool stops, and you'll need to sign in and scan again to finish what's left.

Facebook only lets an app delete photos that the same app uploaded, and posts that the same app (or Facebook itself) made. Photos you uploaded yourself, and posts made by IFTTT or other apps, can't be removed by this tool. Use the Page Cleaner Clicker extension for those. Deleting a post that holds a photo can remove the photo as well, so scan again after a run and delete any photos that are left in Facebook itself.

Deleting through Facebook is permanent. Download your Page information from Facebook first if you want to keep copies of anything.

Facebook doesn't always return every old post in one scan, especially on Pages with years of content. When a run finishes, press "Scan again" to find anything left over. The tool only removes content posted by the Page itself. Posts that visitors left on the Page, comments, and the Page's profile and cover photos aren't touched.

## Where things are

The code is in the GitHub repository msjag416/page-cleaner, and GitHub Pages serves it from the main branch. The page has a "noindex" tag so Google and Bing leave it out of search results. It doesn't need Search Console. To change the delete speed, edit `DELAY_MS` near the top of the script (3000 means 3 seconds). If the app is ever replaced, update `APP_ID` and `CONFIG_ID` in the same spot. The Graph API version is set to v27.0 in `API_VERSION`, which matches the app's settings in December 2026. Facebook retires old versions after about two years, so this number will need to be changed to a newer version.

## Page Cleaner Clicker (Chrome extension)

The `extension` folder holds a Chrome extension for everything the Graph API refuses. It runs on Facebook's own Content Library screen (business.facebook.com) and clicks the same buttons a person would: the "Actions for this post" button, then "Delete post" (or Archive), then the confirm button. Because it clicks Facebook's own screen, Facebook doesn't care which app made the post.

Files: `manifest.json` (Manifest V3, only the "storage" permission, runs on business.facebook.com and www.facebook.com) and `content.js` (all the code). There's no server, and the code doesn't send anything to any website.

How it works:
- A panel appears in the bottom right corner only on a screen that has Facebook's post list.
- Keep list: one line each, either a post ID or words in the post (for example "Dec 13 at"). Kept posts are skipped.
- Delete or Archive, and a Dry run box. A dry run outlines in yellow every post it would remove and doesn't delete anything.
- Progress is saved in Chrome's extension storage after every post. If the page reloads or the tab is closed, opening the Content Library again picks up where it left off.
- Every 40 removals, and once more at the end, it reloads the page. Any post Facebook said was removed but is still on the list is tried again. If one comes back twice, it's counted as failed and listed so you can delete it by hand.
- It waits 2.5 to 4.5 seconds between posts. If Facebook shows a "temporarily blocked" or "try again later" message, it waits 30 minutes and reloads.
- A post it can't remove is tried twice and then counted as failed.
- "Download list" saves a .csv of every post it has seen, with its status (removed, failed, kept, on page).
- "Clear progress" wipes the saved progress and list but keeps the keep list.

Settings are at the top of `content.js`: `WAIT_MIN_MS`, `WAIT_MAX_MS`, `RELOAD_EVERY`, `BLOCK_WAIT_MS`, `MAX_TRIES`. If Facebook renames its buttons, the words to look for are in `actionButtons()` and `removeOne()`.

Install (one time): unzip `page-cleaner-clicker.zip`, open chrome://extensions, turn on Developer mode (top right), click "Load unpacked" and pick the unzipped folder.

## Tests

The `test` folder holds two Playwright tests that run against fake copies of Facebook, so no real posts are deleted.
- `test_page_cleaner.py` fakes Facebook's Graph API with posts from two apps and photos. It checks the scan splits posts by app, the backup .csv is correct, "Test a few first" marks the right groups and unticks the refused ones, and the main run deletes only what's left in the allowed group.
- `test_extension.py` loads the extension into Chrome with `mock-content-library.html` (a fake Content Library that loads 10 posts at a time as you scroll, has one post with no Delete choice and one post that comes back after a reload). It runs a dry run, a delete run and an archive run, with a reload by hand partway through, and checks the right posts were removed, kept posts were left alone and both bad posts were counted as failed.

Run them with `python3 test/test_page_cleaner.py` and `python3 test/test_extension.py`. They need Playwright and Chrome for Testing.

## What we learned (Dec 2026 run on the Pro RN Page)

The Graph API deleted 2,939 posts and refused 3,770, all made by other apps or photos. The first version kept trying every refused item one at a time. The in-tab script that finished the job stopped overnight when the page reloaded and lost its place. These two tools fix both problems: Page Cleaner now tests first and skips groups Facebook refuses, and the extension saves its place and checks its work after each reload.
