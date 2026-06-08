/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface MagicLinkEmailProps {
  siteName: string
  confirmationUrl: string
}

export const MagicLinkEmail = ({
  siteName,
  confirmationUrl,
}: MagicLinkEmailProps) => (
  <Html lang="ko" dir="ltr">
    <Head />
    <Preview>말랑프렙 로그인 링크</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={logo}>🧡 말랑프렙</Text>
        <Heading style={h1}>로그인 링크</Heading>
        <Text style={text}>
          아래 버튼을 눌러 말랑프렙에 로그인해주세요. 이 링크는 곧 만료됩니다.
        </Text>
        <Button style={button} href={confirmationUrl}>
          로그인하기
        </Button>
        <Text style={footer}>
          본인이 요청하지 않으셨다면 이 이메일을 무시하셔도 됩니다.
        </Text>
      </Container>
    </Body>
  </Html>
)

export default MagicLinkEmail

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
