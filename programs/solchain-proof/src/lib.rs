//! SolChain B2B · proof program
//!
//! Records each procurement step (order sealed, funds locked, shipment, goods receipt,
//! quality, settlement, field feedback) as an on-chain proof signed by the party's wallet.
//!
//! Only three things go on-chain: the order reference, the step name and a SHA-256 hash
//! of the off-chain record. Prices, quantities and company data never leave the off-chain
//! system; anyone holding the original document can re-hash it and compare.
//!
//! The program is intentionally stateless: proofs are emitted as Anchor events (and a
//! readable log line), so a record costs only the transaction fee and no rent.
//! Escrow rules, scorecards and disputes are on the roadmap as stateful instructions.

use anchor_lang::prelude::*;

// Deployed on devnet with Solana Playground.
declare_id!("BTrjCZYnK6cQYCc6NoBWyvkgCNr777wFBY7NSs2sm6tj");

pub const MAX_ORDER_ID_LEN: usize = 32;
pub const MAX_STEP_LEN: usize = 48;

#[program]
pub mod solchain_proof {
    use super::*;

    /// Records one procurement step as a signed, timestamped proof.
    pub fn record_step(
        ctx: Context<RecordStep>,
        order_id: String,
        step: String,
        hash: [u8; 32],
    ) -> Result<()> {
        require!(
            !order_id.is_empty() && order_id.len() <= MAX_ORDER_ID_LEN,
            ProofError::InvalidOrderId
        );
        require!(
            !step.is_empty() && step.len() <= MAX_STEP_LEN,
            ProofError::InvalidStep
        );
        require!(hash != [0u8; 32], ProofError::EmptyHash);

        let clock = Clock::get()?;
        msg!("SolChainB2B|{}|{}", step, order_id);
        emit!(StepRecorded {
            authority: ctx.accounts.authority.key(),
            order_id,
            step,
            hash,
            slot: clock.slot,
            unix_timestamp: clock.unix_timestamp,
        });
        Ok(())
    }
}

#[derive(Accounts)]
pub struct RecordStep<'info> {
    /// The party that signs the step (buyer, supplier, warehouse, bank...).
    pub authority: Signer<'info>,
}

#[event]
pub struct StepRecorded {
    pub authority: Pubkey,
    pub order_id: String,
    pub step: String,
    pub hash: [u8; 32],
    pub slot: u64,
    pub unix_timestamp: i64,
}

#[error_code]
pub enum ProofError {
    #[msg("order_id must be 1-32 bytes")]
    InvalidOrderId,
    #[msg("step must be 1-48 bytes")]
    InvalidStep,
    #[msg("hash must not be all zeros")]
    EmptyHash,
}
