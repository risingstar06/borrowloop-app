# BorrowLoop 🔄

**BorrowLoop** is a web application designed for USIM students to borrow and lend everyday items with one another. Whether it is a calculator, a lab coat, or a camera, students who require an item can easily locate it, while students with spare items can offer them to others in need.

## The Problem

University students frequently need an item only once or twice — a lab coat for a single class, a presentation clicker for one assignment, or a keyboard for a campus event. Purchasing such items is costly and wasteful, particularly when another student nearby already owns one. However, there is currently no simple or trusted way to identify who owns an item or how to request it. As a result, useful items remain unused while other students spend money unnecessarily.

## The Solution

BorrowLoop connects students who need items with students who have them. Lenders list their items on the platform, borrowers search for and request what they need, and both parties communicate through an integrated chat to arrange the handover. A sharing score system recognises and rewards reliable lenders, allowing students to borrow with confidence. This approach reduces costs for students and minimises waste on campus.

## Features

- **Account and login** — students register using their USIM matrix email; login sessions remain active even after the browser is closed
- **Browse and search** — view all available items, sorted by name, faculty, or category, with faculty-based filtering
- **Borrow request** — select borrowing dates, review the lender's details and item notes, and submit a request in a few steps
- **Real-time chat** — communicate with the lender before borrowing to agree on pickup time and location
- **Item listing** — lenders add their own items with photos, quantity, condition notes, and maximum borrowing duration
- **Request management** — lenders approve or reject requests; borrowers submit return proof (photo and video), which lenders confirm upon receipt
- **Borrow history** — view all previously borrowed items and re-borrow the same item with a single click
- **Sharing score and leaderboard** — lenders earn points for completed lends; the top five lenders are featured on the leaderboard and appreciation pages
- **Wishlist** — post items you wish someone would lend
- **Saved items** — bookmark items to request at a later time
- **Late-return protection** — repeated late returns result in strikes that temporarily suspend borrowing privileges
- **Live synchronisation** — data is synchronised through Firebase, ensuring all devices display the same items, requests, and chats in real time

## Running the Application

No build process or dependencies are required; the application is built entirely with HTML, CSS, and JavaScript.

- **Live application:** https://risingstar06.github.io/borrowloop-app/
- **Locally:** open `index.html` in any browser.

## Technology

The front end is developed using pure HTML, CSS, and JavaScript. Data is stored in **Firebase Realtime Database**, which provides shared cloud synchronisation across all devices, with a textdb.dev fallback and an offline localStorage cache. The live site is hosted on GitHub Pages.

## Team

A hackathon project developed by USIM students.
