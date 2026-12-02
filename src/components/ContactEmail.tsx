import React, { useEffect, useRef, useState } from 'react';
import { contactEmail } from '../content/contact';
import { CONTACT_MARK } from '../content/legal';

export interface ContactEmailProps {
  className?: string;
}

// The address enters the page only after a click, so a robot reading the rendered page doesn't get it
export const ContactEmail: React.FC<ContactEmailProps> = ({ className = 'text-signal-300' }) => {
  const [email, setEmail] = useState('');
  const linkRef = useRef<HTMLAnchorElement>(null);
  const style = `inline-flex min-h-11 items-center text-left underline underline-offset-4 ${className}`;

  // The button that had the focus is gone: move it to the address, which also gets it read out
  useEffect(() => {
    if (email) linkRef.current?.focus();
  }, [email]);

  return (
    <span aria-live="polite">
      {email
        ? <a ref={linkRef} href={`mailto:${email}`} className={`${style} break-all`}>{email}</a>
        : <button type="button" onClick={() => setEmail(contactEmail())} className={`${style} cursor-pointer`}>Mostrar e-mail de contato</button>}
    </span>
  );
};

// A legal paragraph, with the reveal button wherever the text points to the contact address
export const ContactText: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(CONTACT_MARK).map((part, index) => (
      <React.Fragment key={index}>{index > 0 && <ContactEmail />}{part}</React.Fragment>
    ))}
  </>
);
