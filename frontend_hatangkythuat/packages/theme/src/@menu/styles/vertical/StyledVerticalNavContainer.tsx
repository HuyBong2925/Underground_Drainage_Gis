// Third-party Imports
import styled from '@emotion/styled'

// Type Imports
import type { VerticalNavProps } from '../../components/vertical-menu/VerticalNav'

type StyledVerticalNavContainerProps = Pick<VerticalNavProps, 'width' | 'transitionDuration'>

const StyledVerticalNavContainer: React.ComponentType<StyledVerticalNavContainerProps & React.HTMLAttributes<HTMLDivElement>> = styled.div<StyledVerticalNavContainerProps>`
  position: relative;
  z-index: 2;
  block-size: 100%;
  inline-size: 100%;
  border-inline-end: 1px solid #efefef;

  /* Transition */
  transition-property: inline-size, inset-inline-start;
  transition-duration: ${({ transitionDuration }) => `${transitionDuration}ms`};
  transition-timing-function: ease-in-out;
`

export default StyledVerticalNavContainer
