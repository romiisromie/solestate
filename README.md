# SolEstate — Fractional Real Estate Ownership on Solana

[![License: MIT](https://img.shields.io/badge/License-MIT-14F195.svg)](LICENSE)
[![Solana](https://img.shields.io/badge/Solana-devnet-9945FF)](https://solana.com)
[![Hackathon](https://img.shields.io/badge/Decentrathon-2026-14F195)](https://colosseum.org)

> Buy fractional ownership of real estate from $50 and earn rental income automatically on Solana.

[Live Demo](https://solestate-lac.vercel.app)

## Team

| Name | Role |
|------|------|
| Ramina | Team Lead & UI/UX Designer & Frontend Developer |
| Rakhat | Blockchain Developer & Full-stack Developer |

## Problem

- Buying real estate requires hundreds of thousands of dollars
- No way to own a small fraction of a property
- Rental income is not transparent
- Ownership transfer is slow and expensive

## Solution

SolEstate tokenizes real estate into 1000 SPL tokens on Solana. Each token = 0.1% ownership. Rental income is distributed automatically through smart contracts.

## Why Solana

- Ownership exists only on-chain — no centralized database
- SPL tokens enforce ownership via wallet signature
- Yield distributed to 100+ investors for fractions of a cent
- Proof-of-Asset hash stored permanently in PDA

## 3D Home Page

- Scroll-driven flight over a 3D city with the three properties; drag to rotate a building
- 1000 particles, one per token: sold tokens glow, and your previewed share lights up in gold
- Liquid glass rendered in WebGL, with adjustable refraction, blur, dispersion, highlights and more
- Day and night modes, a lighter mode for phones, and support for reduced motion

## Tech Stack

- *Smart Contract:* Rust · Anchor Framework
- *Frontend:* Next.js · TypeScript · TailwindCSS
- *3D:* Three.js · custom GLSL shaders
- *Wallet:* Phantom · Solana Wallet Adapter
- *Network:* Solana Devnet
- *Deployment:* Vercel

## Live Demo

https://solestate-lac.vercel.app

## Quick Start

```bash
git clone https://github.com/romiisromie/solestate
cd solestate
npm install
npm run dev

# .env.local example
NEXT_PUBLIC_SOL_USD_RATE=140
NEXT_PUBLIC_ALMATY_TREASURY=REPLACE_WITH_DEVNET_WALLET
NEXT_PUBLIC_ASTANA_TREASURY=REPLACE_WITH_DEVNET_WALLET
NEXT_PUBLIC_SHYMKENT_TREASURY=REPLACE_WITH_DEVNET_WALLET
