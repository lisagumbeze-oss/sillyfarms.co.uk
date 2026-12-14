export type ComplianceDecisionStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'NEEDS_INFORMATION'
  | 'APPROVED'
  | 'REJECTED'
  | 'BLOCKED';

export interface ComplianceEvaluationInput {
  readonly requestedStatus: ComplianceDecisionStatus;
  readonly reviewerId: string;
  readonly productCreatedBy: string | null;
  readonly containsControlledSubstance: boolean;
  readonly supplierVerificationStatus: string | null;
  readonly documentCount: number;
  readonly verifiedOrPresentDocumentCount: number;
  readonly ingredientsVerified: boolean;
  readonly supplierVerified: boolean;
  readonly documentationVerified: boolean;
  readonly allergenInformationVerified: boolean;
  readonly legalClassificationVerified: boolean;
  readonly regulatoryBasisReference: string;
  readonly reviewNotes: string;
  readonly explicitConfirmation: boolean;
}

export interface ComplianceEvaluationOutcome {
  readonly allowed: boolean;
  readonly resultingProductStatus:
    | 'PENDING_REVIEW'
    | 'APPROVED'
    | 'REJECTED'
    | 'BLOCKED';
  readonly resultingComplianceStatus: ComplianceDecisionStatus;
  readonly rejectionCode?:
    | 'CONTROLLED_SUBSTANCE_PROHIBITED'
    | 'ROLE_SEPARATION_REQUIRED'
    | 'MISSING_SUPPLIER_VERIFICATION'
    | 'MISSING_DOCUMENTATION'
    | 'INCOMPLETE_VERIFICATION_CHECKS'
    | 'CONFIRMATION_REQUIRED'
    | 'MISSING_EVIDENCE_NOTES';
  readonly message: string;
}

export function evaluateComplianceDecision(
  input: ComplianceEvaluationInput
): ComplianceEvaluationOutcome {
  const notes = input.reviewNotes.trim();
  const regRef = input.regulatoryBasisReference.trim();

  if (notes.length < 10) {
    return {
      allowed: false,
      resultingProductStatus: 'PENDING_REVIEW',
      resultingComplianceStatus: 'NEEDS_INFORMATION',
      rejectionCode: 'MISSING_EVIDENCE_NOTES',
      message: 'Review notes of at least 10 characters are required to preserve decision evidence.',
    };
  }

  // Hard-blocking rule for controlled / prohibited substances
  if (input.containsControlledSubstance) {
    if (input.requestedStatus === 'APPROVED') {
      return {
        allowed: false,
        resultingProductStatus: 'BLOCKED',
        resultingComplianceStatus: 'BLOCKED',
        rejectionCode: 'CONTROLLED_SUBSTANCE_PROHIBITED',
        message:
          'Hard block: products identified with controlled or prohibited substances cannot be approved.',
      };
    }

    if (input.requestedStatus === 'REJECTED' || input.requestedStatus === 'BLOCKED') {
      return {
        allowed: true,
        resultingProductStatus: input.requestedStatus,
        resultingComplianceStatus: input.requestedStatus,
        message: 'Product marked blocked/rejected due to controlled substance restriction.',
      };
    }
  }

  if (input.requestedStatus === 'APPROVED') {
    if (!input.explicitConfirmation) {
      return {
        allowed: false,
        resultingProductStatus: 'PENDING_REVIEW',
        resultingComplianceStatus: 'IN_PROGRESS',
        rejectionCode: 'CONFIRMATION_REQUIRED',
        message: 'Explicit confirmation is required before recording an internal approval decision.',
      };
    }

    if (input.productCreatedBy && input.productCreatedBy === input.reviewerId) {
      return {
        allowed: false,
        resultingProductStatus: 'PENDING_REVIEW',
        resultingComplianceStatus: 'IN_PROGRESS',
        rejectionCode: 'ROLE_SEPARATION_REQUIRED',
        message:
          'Role separation rule: the administrator who created the product cannot approve its compliance review.',
      };
    }

    if (!input.supplierVerified || input.supplierVerificationStatus !== 'VERIFIED') {
      return {
        allowed: false,
        resultingProductStatus: 'PENDING_REVIEW',
        resultingComplianceStatus: 'NEEDS_INFORMATION',
        rejectionCode: 'MISSING_SUPPLIER_VERIFICATION',
        message:
          'Supplier identity must be linked and marked VERIFIED before internal product approval.',
      };
    }

    if (input.documentCount === 0 || input.verifiedOrPresentDocumentCount === 0) {
      return {
        allowed: false,
        resultingProductStatus: 'PENDING_REVIEW',
        resultingComplianceStatus: 'NEEDS_INFORMATION',
        rejectionCode: 'MISSING_DOCUMENTATION',
        message:
          'Missing supporting documentation: at least one active non-rejected product/compliance document must be attached.',
      };
    }

    if (
      !input.ingredientsVerified ||
      !input.documentationVerified ||
      !input.allergenInformationVerified ||
      !input.legalClassificationVerified ||
      regRef.length < 5
    ) {
      return {
        allowed: false,
        resultingProductStatus: 'PENDING_REVIEW',
        resultingComplianceStatus: 'NEEDS_INFORMATION',
        rejectionCode: 'INCOMPLETE_VERIFICATION_CHECKS',
        message:
          'All five verification checks (ingredients, supplier, documentation, allergens, UK legal classification) and a regulatory basis reference are required for internal approval.',
      };
    }

    return {
      allowed: true,
      resultingProductStatus: 'APPROVED',
      resultingComplianceStatus: 'APPROVED',
      message:
        'Internal compliance review recorded as APPROVED (internal workflow decision only; not an official regulatory endorsement).',
    };
  }

  if (input.requestedStatus === 'REJECTED') {
    return {
      allowed: true,
      resultingProductStatus: 'REJECTED',
      resultingComplianceStatus: 'REJECTED',
      message: 'Product compliance review marked REJECTED.',
    };
  }

  if (input.requestedStatus === 'BLOCKED') {
    return {
      allowed: true,
      resultingProductStatus: 'BLOCKED',
      resultingComplianceStatus: 'BLOCKED',
      message: 'Product compliance review marked BLOCKED.',
    };
  }

  return {
    allowed: true,
    resultingProductStatus: 'PENDING_REVIEW',
    resultingComplianceStatus: input.requestedStatus,
    message: `Compliance review updated to ${input.requestedStatus}.`,
  };
}
