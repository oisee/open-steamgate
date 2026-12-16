package abap

// DerefAs is ASSIGN ref->* TO <fs> for a field symbol typed with a
// structure: the value the reference points at, when it has that type.
// A reference to anything else is refused (NOT_COMPILED): a system checks
// compatibility by the ABAP type, which the Go host does not reproduce.
//
// It is also ref->* in an operand or target position (#1011, #537), where an
// initial reference is the runtime error DATREF_NOT_ASSIGNED (ABAP keyword
// documentation, dereferencing operator; not measured on A4H).
func DerefAs[T any](d Data, text string) *T {
	if d.P == nil {
		panic(ArithmeticError{Class: "DATREF_NOT_ASSIGNED", Op: text})
	}
	d.Check()
	p, ok := d.P.(*T)
	if !ok {
		panic(NotCompiled(text, "the reference points at a value of another type"))
	}
	return p
}
