import { supabase } from './supabaseClient';

/**
 * Normalizes phone numbers to standard Ghana format (233XXXXXXXXX).
 * Handles numbers like 0241234567, +233241234567, 233 24 123 4567, etc.
 */
export function formatGhanaPhone(raw: string | undefined | null): string {
    if (!raw) return '';
    let cleaned = String(raw).replace(/[^0-9]/g, '');
    if (cleaned.startsWith('0') && cleaned.length === 10) {
        return '233' + cleaned.slice(1);
    }
    if (cleaned.startsWith('233') && cleaned.length === 12) {
        return cleaned;
    }
    if (cleaned.length === 9) {
        return '233' + cleaned;
    }
    return cleaned;
}

/**
 * Validates if the phone number is a valid Ghana mobile number.
 */
export function isValidGhanaPhone(raw: string | undefined | null): boolean {
    const formatted = formatGhanaPhone(raw);
    return formatted.length === 12 && formatted.startsWith('233');
}

/**
 * Default/placeholder phone numbers assigned when a real parent number is unknown.
 * Recipients with these numbers are excluded from SMS blasts.
 */
const DEFAULT_PLACEHOLDER_PHONES = new Set([
    '0500000000',
    '233500000000', // formatted version
    '500000000',
]);

/**
 * Returns true if the phone number is a real parent number (not a placeholder/default).
 */
export function isRealParentPhone(raw: string | undefined | null): boolean {
    if (!raw) return false;
    const cleaned = String(raw).replace(/[^0-9]/g, '');
    return !DEFAULT_PLACEHOLDER_PHONES.has(cleaned) && isValidGhanaPhone(raw);
}

export interface HubtelSMSRecipient {
    phone: string;
    vars?: Record<string, string | number>;
}

export interface SendSmsParams {
    recipients: HubtelSMSRecipient[];
    message: string;
    schoolName?: string;
}

export interface SendSmsResult {
    count: number;       // number actually sent
    skipped: number;     // number skipped (placeholder/missing phone)
    data?: any;
}

/**
 * Dispatches SMS via Supabase Edge Function 'send-sms' connecting to SasuSync (primary) or Hubtel (fallback).
 * Provides clear and actionable diagnostics if the edge function is not deployed.
 */
export async function sendSms(params: SendSmsParams): Promise<SendSmsResult> {
    const { recipients, message, schoolName } = params;

    // Filter out placeholder/default numbers and format real parent phones
    const validRecipients = recipients
        .filter(r => isRealParentPhone(r.phone))
        .map(r => ({
            ...r,
            phone: formatGhanaPhone(r.phone)
        }));

    const skipped = recipients.length - validRecipients.length;
    if (skipped > 0) {
        console.info(`SMS blast: skipped ${skipped} recipient(s) with missing or placeholder phone numbers.`);
    }

    if (validRecipients.length === 0) {
        throw new Error('No valid parent phone numbers found — all recipients have placeholder numbers.');
    }

    // Do NOT prepend schoolName to the body text because:
    // 1) The approved Sender ID (e.g. "Amanpene") already identifies the school at the top of the SMS.
    // 2) Prepending 30+ chars quietly pushes messages over the 160-char limit and doubles SMS costs!
    const finalMessage = message;

    // Dispatches SMS via the deployed Supabase Edge Function 'send-sms'
    // SasuSync/Hubtel credentials are stored securely in Supabase Edge Function secrets
    try {
        const { data, error } = await supabase.functions.invoke('send-sms', {
            body: {
                recipients: validRecipients,
                message: finalMessage,
                senderId: schoolName?.slice(0, 11) || undefined
            }
        });

        if (error) {
            console.error('Supabase Edge Function "send-sms" invocation error:', error);
            throw new Error(`SMS delivery error: ${error.message || 'Failed to dispatch SMS'}`);
        }

        return { count: validRecipients.length, skipped, data };
    } catch (err: any) {
        if (err.message && err.message.includes('pending deployment')) {
            throw err;
        }
        console.error('SMS Gateway Dispatch failure:', err);
        throw new Error(
            err.message ||
            "Unable to reach the SMS gateway. Please ensure your SASUSYNC_API_KEY (or HUBTEL credentials) are configured in Supabase Edge Function secrets."
        );
    }
}

// Backward compatibility alias so existing callers continue to work seamlessly
export const sendHubtelSms = sendSms;
