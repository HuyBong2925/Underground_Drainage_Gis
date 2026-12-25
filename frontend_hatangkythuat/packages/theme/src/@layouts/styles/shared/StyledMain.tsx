// Third-party Imports
import styled from '@emotion/styled'

// Config Imports
import themeConfig from '@configs/themeConfig'

type StyledMainProps = {
  isContentCompact: boolean
}

const StyledMain: React.ComponentType<StyledMainProps & React.HTMLAttributes<HTMLElement>> = styled.main<StyledMainProps>`
  padding: ${themeConfig.layoutPadding}px;
  // flex: 1 1 auto;
  // min-block-size: 100%;
  ${({ isContentCompact }) =>
    isContentCompact &&
    `
    margin-inline: auto;
    max-inline-size: ${themeConfig.compactContentWidth}px;
  `}
`

export default StyledMain
