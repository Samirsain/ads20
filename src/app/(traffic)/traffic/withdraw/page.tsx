import WithdrawPanel from '@/components/WithdrawPanel'

// USDT and INR bank withdrawals with saved payout details (shared with the publisher portal).
export default function TrafficWithdrawPage() {
  return <WithdrawPanel portal="traffic" backHref="/traffic/dashboard" />
}
