import nodemailer, { Transporter } from 'nodemailer'
import { query } from '../config/database'

interface EmailOptions {
  to: string
  subject: string
  html: string
  text?: string
  emailType?: string
  userId?: number
}

class EmailService {
  private transporter: Transporter | null = null
  private initialized = false

  constructor() {
    this.initialize()
  }

  private initialize() {
    const emailUser = process.env.EMAIL_USER
    const emailPassword = process.env.EMAIL_PASSWORD

    // Check if email is properly configured (not placeholder values)
    if (!process.env.EMAIL_HOST ||
        !emailUser ||
        !emailPassword ||
        emailUser === 'your_email@gmail.com' ||
        emailPassword === 'your_app_password') {
      console.warn('⚠️  Email service not configured. Email sending will be disabled.')
      console.warn('   To enable emails, update EMAIL_USER and EMAIL_PASSWORD in .env')
      return
    }

    try {
      this.transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port: parseInt(process.env.EMAIL_PORT || '587'),
        secure: process.env.EMAIL_SECURE === 'true',
        auth: {
          user: emailUser,
          pass: emailPassword,
        },
      })
      this.initialized = true
      console.log('✅ Email service initialized successfully')
    } catch (error) {
      console.error('Failed to initialize email service:', error)
    }
  }

  // Check if email service is configured
  isConfigured(): boolean {
    return this.initialized && this.transporter !== null
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    const { to, subject, html, text, emailType = 'general', userId } = options

    if (!this.initialized || !this.transporter) {
      console.warn('Email service not initialized. Would have sent:', subject, 'to', to)
      // In development, log the email content instead
      if (process.env.NODE_ENV === 'development') {
        console.log('--- Email Content ---')
        console.log('To:', to)
        console.log('Subject:', subject)
        console.log('Body:', text || 'HTML content')
        console.log('--- End Email ---')
      }
      // Log to database even in dev mode
      await this.logEmail(userId, emailType, to, subject, 'sent', null)
      return true // Return true in dev to not block the flow
    }

    try {
      await this.transporter.sendMail({
        from: process.env.EMAIL_FROM || 'NADZ Beauty <noreply@nadzbeauty.com>',
        to,
        subject,
        html,
        text,
      })
      console.log(`Email sent successfully to ${to}`)
      // Log successful email
      await this.logEmail(userId, emailType, to, subject, 'sent', null)
      return true
    } catch (error: any) {
      console.error('Failed to send email:', error)
      // Log failed email
      await this.logEmail(userId, emailType, to, subject, 'failed', error.message || 'Unknown error')
      return false
    }
  }

  // Log email to database
  private async logEmail(
    userId: number | undefined,
    emailType: string,
    recipientEmail: string,
    subject: string,
    status: 'sent' | 'failed' | 'pending',
    errorMessage: string | null
  ): Promise<void> {
    try {
      await query(
        `INSERT INTO email_logs (user_id, email_type, recipient_email, subject, status, error_message, sent_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ${status === 'sent' ? 'NOW()' : 'NULL'}, NOW())`,
        [userId || null, emailType, recipientEmail, subject, status, errorMessage]
      )
    } catch (error) {
      // Don't let logging failure break email flow
      console.error('Failed to log email to database:', error)
    }
  }

  // Email verification
  async sendVerificationEmail(to: string, fullName: string, verificationToken: string): Promise<boolean> {
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email?token=${verificationToken}`

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Verify Your Email - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 20px 0;">Welcome, ${fullName}!</h2>
                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Thank you for creating an account with NADZ Beauty. To complete your registration, please verify your email address by clicking the button below.
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${verificationUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              Verify Email Address
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0;">
                        This link will expire in 24 hours. If you didn't create an account with us, please ignore this email.
                      </p>

                      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">

                      <p style="color: #9ca3af; font-size: 12px; line-height: 18px; margin: 0;">
                        If the button doesn't work, copy and paste this link into your browser:<br>
                        <a href="${verificationUrl}" style="color: #db2777;">${verificationUrl}</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                      <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0 0;">
                        Colombo, Sri Lanka
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Welcome to NADZ Beauty, ${fullName}!

Thank you for creating an account with us. To complete your registration, please verify your email address by clicking the link below:

${verificationUrl}

This link will expire in 24 hours.

If you didn't create an account with us, please ignore this email.

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: 'Verify Your Email - NADZ Beauty',
      html,
      text,
      emailType: 'verification',
    })
  }

  // Password reset email
  async sendPasswordResetEmail(to: string, fullName: string, resetToken: string): Promise<boolean> {
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${resetToken}`

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Reset Your Password - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 20px 0;">Password Reset Request</h2>
                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Hi ${fullName}, we received a request to reset your password. Click the button below to create a new password.
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${resetUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              Reset Password
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0;">
                        This link will expire in 1 hour. If you didn't request a password reset, please ignore this email and your password will remain unchanged.
                      </p>

                      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">

                      <p style="color: #9ca3af; font-size: 12px; line-height: 18px; margin: 0;">
                        If the button doesn't work, copy and paste this link into your browser:<br>
                        <a href="${resetUrl}" style="color: #db2777;">${resetUrl}</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                      <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0 0;">
                        Colombo, Sri Lanka
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Password Reset Request

Hi ${fullName},

We received a request to reset your password. Click the link below to create a new password:

${resetUrl}

This link will expire in 1 hour.

If you didn't request a password reset, please ignore this email and your password will remain unchanged.

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: 'Reset Your Password - NADZ Beauty',
      html,
      text,
      emailType: 'password_reset',
    })
  }

  // Welcome email (sent after verification)
  async sendWelcomeEmail(to: string, fullName: string): Promise<boolean> {
    const shopUrl = `${process.env.FRONTEND_URL}/shop`

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Welcome to NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 20px 0;">Welcome to the Family, ${fullName}!</h2>
                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Your email has been verified and your account is now active. Get ready to explore premium French cosmetics curated for your unique beauty needs.
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Here's what you can do now:
                      </p>

                      <ul style="color: #374151; font-size: 16px; line-height: 28px; padding-left: 20px; margin: 0 0 20px 0;">
                        <li>Browse our curated collection of premium cosmetics</li>
                        <li>Create your personalized wishlist</li>
                        <li>Enjoy exclusive member-only offers</li>
                        <li>Track your orders easily</li>
                      </ul>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${shopUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              Start Shopping
                            </a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                      <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0 0;">
                        Colombo, Sri Lanka
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Welcome to NADZ Beauty, ${fullName}!

Your email has been verified and your account is now active.

Here's what you can do now:
- Browse our curated collection of premium cosmetics
- Create your personalized wishlist
- Enjoy exclusive member-only offers
- Track your orders easily

Start shopping: ${shopUrl}

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: 'Welcome to NADZ Beauty!',
      html,
      text,
      emailType: 'welcome',
    })
  }

  // Order confirmation email
  async sendOrderConfirmationEmail(
    to: string,
    fullName: string,
    orderNumber: string,
    orderDetails: {
      items: Array<{
        product_name: string
        quantity: number
        unit_price: number
        line_total: number
      }>
      subtotal: number
      shipping_cost: number
      discount_amount?: number
      coupon_code?: string
      grand_total: number
      grand_total_sgd: number
      shipping_address: {
        full_name: string
        address_line1: string
        address_line2?: string | null
        city: string
        state: string
        postal_code: string
        country: string
        phone: string
      }
    }
  ): Promise<boolean> {
    const orderUrl = `${process.env.FRONTEND_URL}/checkout/confirmation?order=${orderNumber}`

    const itemsHtml = orderDetails.items.map(item => `
      <tr>
        <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb;">
          <p style="margin: 0; color: #111827; font-size: 14px;">${item.product_name}</p>
          <p style="margin: 4px 0 0 0; color: #6b7280; font-size: 12px;">Qty: ${item.quantity}</p>
        </td>
        <td style="padding: 12px 0; border-bottom: 1px solid #e5e7eb; text-align: right;">
          <p style="margin: 0; color: #111827; font-size: 14px;">LKR ${item.line_total.toLocaleString()}</p>
        </td>
      </tr>
    `).join('')

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Order Confirmation - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Success Icon -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
                  <tr>
                    <td style="text-align: center;">
                      <div style="width: 64px; height: 64px; background-color: #d1fae5; border-radius: 50%; display: inline-block; line-height: 64px;">
                        <span style="color: #059669; font-size: 32px;">✓</span>
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 10px 0; text-align: center;">Thank You for Your Order!</h2>
                      <p style="color: #6b7280; font-size: 14px; text-align: center; margin: 0 0 30px 0;">
                        Order #${orderNumber}
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Hi ${fullName}, we've received your order and it's being processed. We'll send you a shipping confirmation once your order is on its way.
                      </p>

                      <!-- Order Items -->
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 20px 0;">
                        <thead>
                          <tr>
                            <th style="text-align: left; padding-bottom: 12px; border-bottom: 2px solid #e5e7eb; color: #6b7280; font-size: 12px; text-transform: uppercase;">Item</th>
                            <th style="text-align: right; padding-bottom: 12px; border-bottom: 2px solid #e5e7eb; color: #6b7280; font-size: 12px; text-transform: uppercase;">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          ${itemsHtml}
                        </tbody>
                      </table>

                      <!-- Order Summary -->
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 20px;">
                        <tr>
                          <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Subtotal</td>
                          <td style="padding: 8px 0; color: #111827; font-size: 14px; text-align: right;">LKR ${orderDetails.subtotal.toLocaleString()}</td>
                        </tr>
                        <tr>
                          <td style="padding: 8px 0; color: #6b7280; font-size: 14px;">Shipping</td>
                          <td style="padding: 8px 0; color: ${orderDetails.shipping_cost === 0 ? '#059669' : '#111827'}; font-size: 14px; text-align: right;">${orderDetails.shipping_cost === 0 ? 'Free' : `LKR ${orderDetails.shipping_cost.toLocaleString()}`}</td>
                        </tr>
                        ${orderDetails.discount_amount && orderDetails.discount_amount > 0 ? `
                        <tr>
                          <td style="padding: 8px 0; color: #059669; font-size: 14px;">Discount${orderDetails.coupon_code ? ` (${orderDetails.coupon_code})` : ''}</td>
                          <td style="padding: 8px 0; color: #059669; font-size: 14px; text-align: right;">-LKR ${orderDetails.discount_amount.toLocaleString()}</td>
                        </tr>
                        ` : ''}
                        <tr>
                          <td style="padding: 12px 0; border-top: 2px solid #e5e7eb; color: #111827; font-size: 18px; font-weight: 600;">Total</td>
                          <td style="padding: 12px 0; border-top: 2px solid #e5e7eb; color: #111827; font-size: 18px; font-weight: 600; text-align: right;">LKR ${orderDetails.grand_total.toLocaleString()}</td>
                        </tr>
                        <tr>
                          <td colspan="2" style="padding-top: 4px; color: #9ca3af; font-size: 12px; text-align: right;">
                            Paid: SGD ${orderDetails.grand_total_sgd.toFixed(2)}
                          </td>
                        </tr>
                      </table>

                      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 30px 0;">

                      <!-- Shipping Address -->
                      <h3 style="color: #111827; font-size: 16px; margin: 0 0 12px 0;">Shipping Address</h3>
                      <p style="color: #374151; font-size: 14px; line-height: 22px; margin: 0;">
                        ${orderDetails.shipping_address.full_name}<br>
                        ${orderDetails.shipping_address.address_line1}<br>
                        ${orderDetails.shipping_address.address_line2 ? orderDetails.shipping_address.address_line2 + '<br>' : ''}
                        ${orderDetails.shipping_address.city}, ${orderDetails.shipping_address.state} ${orderDetails.shipping_address.postal_code}<br>
                        ${orderDetails.shipping_address.country}<br>
                        ${orderDetails.shipping_address.phone}
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${orderUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              View Order Details
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0; text-align: center;">
                        Have questions? Contact us at <a href="mailto:support@nadzbeauty.com" style="color: #db2777;">support@nadzbeauty.com</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                      <p style="color: #9ca3af; font-size: 12px; margin: 10px 0 0 0;">
                        Colombo, Sri Lanka
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const itemsText = orderDetails.items.map(item =>
      `- ${item.product_name} x ${item.quantity} - LKR ${item.line_total.toLocaleString()}`
    ).join('\n')

    const discountText = orderDetails.discount_amount && orderDetails.discount_amount > 0
      ? `Discount${orderDetails.coupon_code ? ` (${orderDetails.coupon_code})` : ''}: -LKR ${orderDetails.discount_amount.toLocaleString()}\n`
      : ''

    const text = `
Thank You for Your Order!

Order #${orderNumber}

Hi ${fullName},

We've received your order and it's being processed. We'll send you a shipping confirmation once your order is on its way.

ORDER ITEMS:
${itemsText}

Subtotal: LKR ${orderDetails.subtotal.toLocaleString()}
Shipping: ${orderDetails.shipping_cost === 0 ? 'Free' : `LKR ${orderDetails.shipping_cost.toLocaleString()}`}
${discountText}Total: LKR ${orderDetails.grand_total.toLocaleString()}
Paid: SGD ${orderDetails.grand_total_sgd.toFixed(2)}

SHIPPING ADDRESS:
${orderDetails.shipping_address.full_name}
${orderDetails.shipping_address.address_line1}
${orderDetails.shipping_address.address_line2 || ''}
${orderDetails.shipping_address.city}, ${orderDetails.shipping_address.state} ${orderDetails.shipping_address.postal_code}
${orderDetails.shipping_address.country}
${orderDetails.shipping_address.phone}

View your order: ${orderUrl}

Have questions? Contact us at support@nadzbeauty.com

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: `Order Confirmed - #${orderNumber} - NADZ Beauty`,
      html,
      text,
      emailType: 'order_confirmation',
    })
  }

  // Shipping confirmation email
  async sendShippingConfirmationEmail(
    to: string,
    fullName: string,
    orderNumber: string,
    trackingNumber?: string,
    trackingUrl?: string,
    estimatedDelivery?: string
  ): Promise<boolean> {
    const orderUrl = `${process.env.FRONTEND_URL}/account/orders`

    const trackingSection = trackingNumber ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #fdf2f8; border-radius: 8px; padding: 20px; margin: 20px 0;">
        <tr>
          <td>
            <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Tracking Number</p>
            <p style="margin: 0; color: #111827; font-size: 18px; font-weight: 600;">${trackingNumber}</p>
            ${trackingUrl ? `<a href="${trackingUrl}" style="color: #db2777; font-size: 14px; margin-top: 8px; display: inline-block;">Track Package →</a>` : ''}
          </td>
        </tr>
      </table>
    ` : ''

    const deliverySection = estimatedDelivery ? `
      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 20px 0;">
        <strong>Estimated Delivery:</strong> ${estimatedDelivery}
      </p>
    ` : ''

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Your Order Has Shipped - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Shipping Icon -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
                  <tr>
                    <td style="text-align: center;">
                      <div style="width: 64px; height: 64px; background-color: #dbeafe; border-radius: 50%; display: inline-block; line-height: 64px;">
                        <span style="font-size: 32px;">📦</span>
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 10px 0; text-align: center;">Your Order is On Its Way!</h2>
                      <p style="color: #6b7280; font-size: 14px; text-align: center; margin: 0 0 30px 0;">
                        Order #${orderNumber}
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Hi ${fullName}, great news! Your order has been shipped and is on its way to you.
                      </p>

                      ${trackingSection}
                      ${deliverySection}

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${orderUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              View Order Details
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0; text-align: center;">
                        Have questions? Contact us at <a href="mailto:support@nadzbeauty.com" style="color: #db2777;">support@nadzbeauty.com</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Your Order is On Its Way!

Order #${orderNumber}

Hi ${fullName},

Great news! Your order has been shipped and is on its way to you.

${trackingNumber ? `Tracking Number: ${trackingNumber}` : ''}
${trackingUrl ? `Track your package: ${trackingUrl}` : ''}
${estimatedDelivery ? `Estimated Delivery: ${estimatedDelivery}` : ''}

View your order: ${orderUrl}

Have questions? Contact us at support@nadzbeauty.com

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: `Your Order Has Shipped - #${orderNumber} - NADZ Beauty`,
      html,
      text,
      emailType: 'shipping_update',
    })
  }

  // Order delivered email
  async sendOrderDeliveredEmail(
    to: string,
    fullName: string,
    orderNumber: string
  ): Promise<boolean> {
    const reviewUrl = `${process.env.FRONTEND_URL}/account/orders`

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Your Order Has Been Delivered - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Delivered Icon -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
                  <tr>
                    <td style="text-align: center;">
                      <div style="width: 64px; height: 64px; background-color: #d1fae5; border-radius: 50%; display: inline-block; line-height: 64px;">
                        <span style="font-size: 32px;">🎉</span>
                      </div>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 10px 0; text-align: center;">Your Order Has Been Delivered!</h2>
                      <p style="color: #6b7280; font-size: 14px; text-align: center; margin: 0 0 30px 0;">
                        Order #${orderNumber}
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Hi ${fullName}, your order has been delivered! We hope you love your new products.
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        We'd love to hear about your experience. Once you've tried your products, please take a moment to leave a review - it helps other customers and means the world to us!
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${reviewUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              Leave a Review
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0; text-align: center;">
                        Have questions or concerns? Contact us at <a href="mailto:support@nadzbeauty.com" style="color: #db2777;">support@nadzbeauty.com</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Your Order Has Been Delivered!

Order #${orderNumber}

Hi ${fullName},

Your order has been delivered! We hope you love your new products.

We'd love to hear about your experience. Once you've tried your products, please take a moment to leave a review.

Leave a review: ${reviewUrl}

Have questions? Contact us at support@nadzbeauty.com

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: `Your Order Has Been Delivered - #${orderNumber} - NADZ Beauty`,
      html,
      text,
      emailType: 'delivery_confirmation',
    })
  }

  // Order cancelled email
  async sendOrderCancelledEmail(
    to: string,
    fullName: string,
    orderNumber: string,
    reason?: string
  ): Promise<boolean> {
    const shopUrl = `${process.env.FRONTEND_URL}/shop`

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Order Cancelled - NADZ Beauty</title>
        </head>
        <body style="margin: 0; padding: 0; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #f9fafb;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; padding: 40px 20px;">
            <tr>
              <td>
                <!-- Header -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <h1 style="font-family: Georgia, serif; color: #db2777; font-size: 28px; margin: 0;">NADZ Beauty</h1>
                      <p style="color: #6b7280; font-size: 14px; margin-top: 5px;">French Elegance Meets Tropical Beauty</p>
                    </td>
                  </tr>
                </table>

                <!-- Main Content -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; padding: 40px;">
                  <tr>
                    <td>
                      <h2 style="color: #111827; font-size: 24px; margin: 0 0 10px 0; text-align: center;">Order Cancelled</h2>
                      <p style="color: #6b7280; font-size: 14px; text-align: center; margin: 0 0 30px 0;">
                        Order #${orderNumber}
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        Hi ${fullName}, your order has been cancelled${reason ? `: ${reason}` : '.'} If a payment was made, a refund will be processed within 5-10 business days.
                      </p>

                      <p style="color: #374151; font-size: 16px; line-height: 24px; margin: 0 0 20px 0;">
                        If you didn't request this cancellation or have any questions, please contact us immediately.
                      </p>

                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 30px 0;">
                        <tr>
                          <td style="text-align: center;">
                            <a href="${shopUrl}" style="display: inline-block; background-color: #db2777; color: #ffffff; text-decoration: none; padding: 14px 32px; border-radius: 8px; font-weight: 600; font-size: 16px;">
                              Continue Shopping
                            </a>
                          </td>
                        </tr>
                      </table>

                      <p style="color: #6b7280; font-size: 14px; line-height: 20px; margin: 20px 0 0 0; text-align: center;">
                        Need help? Contact us at <a href="mailto:support@nadzbeauty.com" style="color: #db2777;">support@nadzbeauty.com</a>
                      </p>
                    </td>
                  </tr>
                </table>

                <!-- Footer -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top: 30px;">
                  <tr>
                    <td style="text-align: center;">
                      <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                        &copy; ${new Date().getFullYear()} NADZ Beauty. All rights reserved.
                      </p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = `
Order Cancelled

Order #${orderNumber}

Hi ${fullName},

Your order has been cancelled${reason ? `: ${reason}` : '.'} If a payment was made, a refund will be processed within 5-10 business days.

If you didn't request this cancellation or have any questions, please contact us immediately.

Continue shopping: ${shopUrl}

Need help? Contact us at support@nadzbeauty.com

Best regards,
NADZ Beauty Team
    `

    return this.sendEmail({
      to,
      subject: `Order Cancelled - #${orderNumber} - NADZ Beauty`,
      html,
      text,
      emailType: 'order_cancelled',
    })
  }
}

// Export singleton instance
export const emailService = new EmailService()
export default emailService
