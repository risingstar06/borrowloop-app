# BorrowLoop 🔄

**BorrowLoop** is a web app for USIM students to borrow and lend everyday items with each other — a calculator, a lab coat, a camera, anything useful for campus life. Students who need something can find it nearby, and students with extra items can help others by lending them out.

## The Problem

University students often need an item only once or twice — a lab coat for one class, a clicker for one presentation, a keyboard for one event. Buying these is expensive and wasteful, and most of the time someone nearby already owns it. The problem is **you don't know who has it, or how to ask**. There is no simple, trusted way for students to connect with items sitting unused in another student's room.

## The Solution

BorrowLoop connects students who need items with students who have them. Lenders list their items, borrowers search and request them, and both sides chat to arrange the handover. A sharing score rewards reliable lenders, so students can borrow with confidence — cheaper for everyone, and less waste on campus.

## Features

- **Account & login** — students register with their USIM matrix email; logins stay remembered even after closing the browser
- **Browse & search** — see all available items, sort by name, faculty or category, and filter by faculty
- **Request a borrow** — pick your dates, see the lender's details and item notes, and send a request in a few clicks
- **Real-time chat** — message the lender before borrowing to agree on pickup time and place
- **Lend your items** — add your own items with photos, quantity, conditions and max borrow days
- **Request management** — lenders approve or reject requests; borrowers submit return proof (photo + video) and lenders confirm the return
- **Borrow history** — view everything you've borrowed and re-borrow the same item with one click
- **Sharing score & leaderboard** — lenders earn points for completed lends; the top 5 lenders are celebrated on the leaderboard and appreciation pages
- **Wishlist** — post items you wish someone would lend
- **Saves (favourites)** — bookmark items you want to request later
- **Late-return protection** — repeated late returns earn strikes that block a borrower for a few days
- **Live sync everywhere** — data syncs through Firebase, so all devices see the same items, requests and chats in real time

## Run it

No build, no dependencies — it's plain HTML/CSS/JavaScript.

- **Live app:** https://risingstar06.github.io/borrowloop-app/
- **Locally:** open `index.html` in any browser.

## Tech

Pure HTML/CSS/JavaScript front end. Data is stored in **Firebase Realtime Database** (shared cloud sync for all devices), with a textdb.dev fallback and an offline localStorage cache. GitHub Pages hosts the live site.

## Team

Hackathon project by USIM students.
