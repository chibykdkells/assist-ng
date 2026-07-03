/**
 * Invoice OCR Parser
 * Extracts structured invoice data from raw OCR text
 * Uses ML Kit for offline, free text recognition
 */

// ML Kit may not be installed yet, so we handle it gracefully
let TextRecognition: any = null;
try {
  TextRecognition = require('@react-native-ml-kit/text-recognition').TextRecognition;
} catch {
  // Package not yet installed - will fallback to manual entry
}

export type ExtractedInvoiceData = {
  customerName: string;
  customerPhone: string;
  items: Array<{
    description: string;
    quantity: string;
    unitCost: string;
  }>;
  totalSold: string;
  amountPaid: string;
};

/**
 * Recognize text from image using ML Kit (offline, free)
 * @param imagePath - Local file URI from camera/gallery
 * @returns Raw text extracted from image
 */
export async function recognizeInvoiceText(imagePath: string): Promise<string> {
  if (!TextRecognition) {
    throw new Error(
      'ML Kit not installed. Please run: npm install @react-native-ml-kit/text-recognition'
    );
  }

  try {
    const result = await TextRecognition.recognize(imagePath);
    return result.text || '';
  } catch (error) {
    throw new Error(
      error instanceof Error
        ? `OCR failed: ${error.message}`
        : 'Could not extract text from image'
    );
  }
}

/**
 * Extract phone number from text
 * Looks for Nigerian number patterns: +234..., 0234..., etc.
 */
function extractPhoneNumber(text: string): string {
  // Try Nigerian formats: +234, 0234, etc.
  const nigerianPatterns = [
    /\+234\d{10}/, // +234XXXXXXXXXX
    /234\d{10}/, // 234XXXXXXXXXX
    /0\d{10}/, // 0XXXXXXXXXX
  ];

  for (const pattern of nigerianPatterns) {
    const match = text.match(pattern);
    if (match) {
      let phone = match[0];
      // Normalize to +234 format
      if (phone.startsWith('0')) {
        phone = '+234' + phone.slice(1);
      } else if (phone.startsWith('234') && !phone.startsWith('+')) {
        phone = '+' + phone;
      }
      return phone;
    }
  }
  return '';
}

/**
 * Extract customer name from text
 * Usually near the top or after keywords like "Bill to", "Customer", "Name"
 */
function extractCustomerName(text: string): string {
  const lines = text.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : '';

    // Look for common patterns
    if (
      line.toLowerCase().includes('bill to') ||
      line.toLowerCase().includes('customer') ||
      line.toLowerCase().includes('name')
    ) {
      // Name is usually next line
      if (nextLine && nextLine.length > 0 && nextLine.length < 50) {
        return nextLine.split(/[,\d+]/)[0].trim(); // Remove phone if on same line
      }
    }
  }

  // Fallback: return first non-common line
  const commonWords = [
    'invoice',
    'receipt',
    'bill',
    'total',
    'amount',
    'date',
    'items',
    'qty',
    'assist ng',
  ];
  for (const line of lines) {
    const trimmed = line.trim();
    if (
      trimmed.length > 3 &&
      trimmed.length < 50 &&
      !commonWords.some((w) => trimmed.toLowerCase().includes(w))
    ) {
      return trimmed;
    }
  }

  return '';
}

/**
 * Extract line items from invoice
 * Looks for patterns like: "description qty cost" or "description X @Y"
 */
function extractLineItems(
  text: string
): Array<{ description: string; quantity: string; unitCost: string }> {
  const items: Array<{ description: string; quantity: string; unitCost: string }> = [];
  const lines = text.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip lines that are headers or totals
    if (
      trimmed.length < 5 ||
      trimmed.toLowerCase().includes('bill') ||
      trimmed.toLowerCase().includes('date') ||
      trimmed.toLowerCase().includes('total') ||
      trimmed.toLowerCase().includes('amount') ||
      trimmed.toLowerCase().includes('invoice') ||
      trimmed.toLowerCase().includes('customer')
    ) {
      continue;
    }

    // Pattern: "Description Qty UnitCost"
    // e.g., "Cloth 10 2500" or "Delivery 1 5000"
    const numberMatch = trimmed.match(/(\d+)\s+(\d+)/);
    if (numberMatch) {
      const qty = numberMatch[1];
      const cost = numberMatch[2];

      // Extract description (text before first number)
      const descMatch = trimmed.match(/^([a-zA-Z\s]+?)\s+\d+/);
      if (descMatch) {
        const description = descMatch[1].trim();
        if (description.length > 2 && !description.toLowerCase().includes('assist')) {
          items.push({
            description,
            quantity: qty,
            unitCost: cost,
          });
        }
      }
    }
  }

  return items;
}

/**
 * Extract monetary amounts from text
 * Looks for "NGN XXXXX", currency symbols, or common total keywords
 */
function extractAmount(text: string, keywords: string[]): string {
  const lines = text.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();

    // Check if line contains keyword (case-insensitive)
    const matchesKeyword = keywords.some((kw) =>
      trimmed.toLowerCase().includes(kw.toLowerCase())
    );

    if (!matchesKeyword) continue;

    // Extract number from line (remove "NGN", "₦", "N" prefix)
    const numberMatch = trimmed.match(/(?:NGN|₦|N|N=)?\s*(\d+(?:,\d{3})*)\s*$/);
    if (numberMatch) {
      return numberMatch[1].replace(/,/g, '');
    }
  }

  return '';
}

/**
 * Main parser: Extract structured invoice data from OCR text
 */
export function parseInvoiceText(ocrText: string): ExtractedInvoiceData {
  if (!ocrText || ocrText.trim().length === 0) {
    return {
      customerName: '',
      customerPhone: '',
      items: [],
      totalSold: '',
      amountPaid: '',
    };
  }

  const customerName = extractCustomerName(ocrText);
  const customerPhone = extractPhoneNumber(ocrText);
  const items = extractLineItems(ocrText);
  const totalSold = extractAmount(ocrText, [
    'total sold',
    'total amount',
    'subtotal',
    'total =',
  ]);
  const amountPaid = extractAmount(ocrText, [
    'amount paid',
    'paid',
    'received',
    'payment',
  ]);

  return {
    customerName: customerName || 'Customer',
    customerPhone,
    items,
    totalSold,
    amountPaid,
  };
}

/**
 * Full pipeline: Image → OCR → Parse → Structured Data
 */
export async function extractInvoiceFromImage(
  imagePath: string
): Promise<{
  success: boolean;
  data?: ExtractedInvoiceData;
  rawText?: string;
  error?: string;
  confidence?: 'high' | 'medium' | 'low';
}> {
  try {
    // Step 1: Recognize text from image
    const rawText = await recognizeInvoiceText(imagePath);

    if (!rawText || rawText.trim().length === 0) {
      return {
        success: false,
        error: 'No text found in image. Please ensure invoice is clear and well-lit.',
      };
    }

    // Step 2: Parse OCR text
    const extractedData = parseInvoiceText(rawText);

    // Step 3: Estimate confidence based on extracted fields
    let confidence: 'high' | 'medium' | 'low' = 'medium';
    const filledFields = [
      extractedData.customerName,
      extractedData.customerPhone,
      extractedData.totalSold,
    ].filter((f) => f.length > 0).length;

    if (filledFields === 3) confidence = 'high';
    else if (filledFields <= 1) confidence = 'low';

    return {
      success: true,
      data: extractedData,
      rawText,
      confidence,
    };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to extract invoice data from image',
    };
  }
}
