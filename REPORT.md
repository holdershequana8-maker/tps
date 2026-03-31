# Transaction Processing System — Project Summary

## What It Is

A web-based Point of Sale (POS) application built for **Holders Shopping Complex** that records sales transactions in real time and stores them in a Google Sheet database.

---

## How It Works

### Making a Sale

The cashier opens the app and sees two main screens — the **POS Entry** screen and the **Daily Report**.

On the POS screen, the cashier:
1. Clicks a product from the catalog to add it to the transaction
2. Adjusts quantities if needed
3. Enters their Cashier ID and selects a payment method (Cash, Credit, Debit, etc.)
4. Clicks **Commit Transaction**

The system automatically calculates subtotals, tax, and the final total before saving.

### What Gets Recorded

Every transaction captures:
- A unique Transaction ID and timestamp (date & time)
- Store ID and Cashier ID
- Each item sold — code, description, quantity, unit price, and line total
- Payment method
- Subtotal, tax, and transaction total

### The Database

Transactions are saved directly to a **Google Sheet**, which acts as the system's database. Each line item in a sale becomes its own row in the sheet, making it easy to search, filter, and export the data.

---

## The Daily Report

The Daily Report tab pulls all historical data from the Google Sheet and displays:

- **Summary** — total number of transactions, gross sales, tax collected, and total revenue for the selected day
- **Items Sold** — a ranked list of every product sold and how much revenue each generated
- **Revenue by Category** — sales broken down by department (Produce, Dairy, Meat, etc.)
- **Payment Methods** — how many transactions were paid by cash, card, mobile, etc.
- **Transaction Log** — a full list of every transaction for the day

The cashier can switch between dates using the date filter at the top of the report, and click **Refresh** to pull the latest data at any time.

---

## Technology Used

| Component | Tool |
|---|---|
| User Interface | React (JavaScript) |
| Styling | CSS |
| Database | Google Sheets |
| Backend Logic | Google Apps Script |
| Hosting | Vercel |

---

## Why This Approach

The system was designed to be as simple as possible for a small business setting. By using Google Sheets as the database, there is no need for a dedicated server or complex database setup. The data is always accessible, easy to read, and can be opened by anyone with a Google account. The web app itself is hosted for free on Vercel and works on any device with a browser.
