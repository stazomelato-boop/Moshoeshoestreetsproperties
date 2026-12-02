export const COMPANY_LOGO_SRC =
  '/assets/aistudio/WhatsApp_Image_2026-11-20_at_12.06.02_e7543e51.jpeg';

interface CompanyLogoProps {
  className?: string;
}

/**
 * Displays the Moshoeshoe Street Properties logo lockup cleanly framed
 * from the uploaded company brand banner (851x315; logo bounds x:282..545, y:78..149).
 */
export function CompanyLogo({ className = 'w-[188px]' }: CompanyLogoProps) {
  return (
    <span
      className={`relative block overflow-hidden bg-white aspect-[263/71] shrink-0 select-none ${className}`}
    >
      <img
        src={COMPANY_LOGO_SRC}
        alt="Moshoeshoe Street Properties"
        draggable={false}
        className="absolute max-w-none w-[323.57%] h-auto -left-[107.22%] -top-[109.86%] pointer-events-none"
      />
    </span>
  );
}
