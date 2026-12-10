-- Keep the dashboard group invite and WhatsApp customer-care number aligned.
UPDATE public.settings
SET value = CASE key
  WHEN 'whatsapp_link' THEN 'https://chat.whatsapp.com/EODQuSbCyqM0OJjq75A4YP?s=cl&p=a&iam=2'
  WHEN 'support_link' THEN 'https://wa.me/2348088672289'
END
WHERE key IN ('whatsapp_link', 'support_link');
