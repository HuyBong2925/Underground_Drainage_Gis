// Third-party Imports
import styled from '@emotion/styled'

// Type Imports
import type { SubMenuContentProps } from '../components/vertical-menu/SubMenuContent'

const StyledSubMenuContent: React.ComponentType<
  SubMenuContentProps & React.HTMLAttributes<HTMLDivElement> & React.RefAttributes<HTMLDivElement>
> = styled.div<SubMenuContentProps>`
  display: none;
  overflow: hidden;
  z-index: 999;
  transition: ${({ transitionDuration }) => `block-size ${transitionDuration}ms ease-in-out`};
  box-sizing: border-box;
  position: static !important;
  transform: none !important;

  ${({ rootStyles }) => rootStyles};
`

export default StyledSubMenuContent
