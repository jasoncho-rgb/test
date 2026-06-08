/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface EmailChangeEmailProps {
  siteName: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({
  siteName,
  email,
  newEmail,
  confirmationUrl,
}: EmailChangeEmailProps) => (
  <Html lang="ko" dir="ltr">
    <Head />
    <Preview>말랑프렙 이메일 변경 확인</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={logo}>🧡 말랑프렙</Text>
        <Heading style={h1}>이메일 변경 확인</Heading>
        <Text style={text}>
          이메일 주소를{' '}
          <Link href={`mailto:${email}`} style={linkStyle}>
            {email}
          </Link>
          에서{' '}
          <Link href={`mailto:${newEmail}`} style={linkStyle}>
            {newEmail}
          </Link>
          (으)로 변경 요청하셨습니다.
        </Text>
        <Text style={text}>아래 버튼을 눌러 변경을 확인해주세요.</Text>
        <Button style={button} href={confirmationUrl}>
          이메일 변경 확인하기
        </Button>
        <Text style={footer}>
          본인이 요청하지 않으셨다면 즉시 계정 보안을 확인해주세요.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default EmailChangeEmail

const main = { backgroundColor: '#ffffff', fontFamily: "'Nunito', 'Apple SD Gothic Neo', sans-serif" }
const container = { padding: '32px 28px' }
const logo = {
  fontSize: '20px',
  fontWeight: 'bold' as const,
  color: 'hsl(220, 80%, 56%)',
  margin: '0 0 24px',
  fontFamily: "'Fredoka', 'Nunito', sans-serif",
}
const h1 = {
  fontSize: '24px',
  fontWeight: 'bold' as const,
  color: 'hsl(220, 15%, 13%)',
  margin: '0 0 16px',
  fontFamily: "'Fredoka', 'Nunito', sans-serif",
}
const text = {
  fontSize: '15px',
  color: 'hsl(220, 10%, 46%)',
  lineHeight: '1.6',
  margin: '0 0 20px',
}
const linkStyle = { color: 'hsl(220, 80%, 56%)', textDecoration: 'underline' }
const button = {
  backgroundColor: 'hsl(220, 80%, 56%)',
  color: '#ffffff',
  fontSize: '15px',
  fontWeight: 'bold' as const,
  borderRadius: '14px',
  padding: '14px 24px',
  textDecoration: 'none',
}
const footer = { fontSize: '12px', color: '#999999', margin: '32px 0 0' }
